"use server";

import { revalidatePath } from "next/cache";
import { asc, eq, sql } from "drizzle-orm";
import { isUsingMockDb } from "~db/index";
import { reportItems, reportRevisions, surveyReports, users } from "~db/schema";
import { UserError } from "@/lib/action-result";
import { safe } from "@/server/action-utils";
import { can, getSupervisorBranchRestriction, requireUser } from "@/server/permissions";
import { withActor } from "@/server/audit";
import { invalidateDashboardStatsCache } from "@/server/queries/reports";
import { formatErrorDetails, recordErrorLog } from "@/lib/system/errorLog";
import {
  draftHeaderSchema,
  HEADER_LABELS,
  missingHeaderFields,
} from "@/lib/zod";

function revalidateReportPaths(reportId: string) {
  invalidateDashboardStatsCache();
  revalidatePath(`/reports/${reportId}`);
  revalidatePath(`/en/reports/${reportId}`);
  revalidatePath(`/am/reports/${reportId}`);
  revalidatePath(`/om/reports/${reportId}`);
  revalidatePath("/reports");
  revalidatePath("/en/reports");
  revalidatePath("/am/reports");
  revalidatePath("/om/reports");
}

export async function createDraftReport() {
  const user = await requireUser();

  const id = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [u] = await tx
        .select({ id: users.id, branchId: users.branchId })
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1);

      if (!u) {
        throw new Error(
          "Your session is out of date. Please sign out and sign in again.",
        );
      }
      if (u.branchId == null) {
        throw new Error("Your account is not assigned to a branch. Contact an administrator.");
      }

      // Housekeeping: periodically drop empty drafts nobody touched for 14 days (~10% of calls)
      if (!isUsingMockDb() && Math.random() < 0.1) {
        await tx.execute(sql`
          delete from survey_reports
          where id in (
            select r.id from survey_reports r
            where r.status = 'draft' and r.created_at < now() - interval '14 days'
              and r.plate_no is null and r.chassis_no is null and r.vehicle_type is null
              and r.model is null and r.coverage is null
              and not exists (select 1 from report_items i where i.report_id = r.id)
            limit 50)`);
      }

      // Reuse this surveyor's untouched draft instead of piling up empty ones
      const reuse = await tx.execute<{ id: string }>(sql`
        select r.id
        from survey_reports r
        where r.surveyor_id = ${u.id}::uuid
          and r.status = 'draft'
          and r.plate_no is null and r.chassis_no is null
          and r.vehicle_type is null and r.model is null and r.coverage is null
          and not exists (select 1 from report_items i where i.report_id = r.id)
        order by r.created_at desc
        limit 1`);
      if (reuse.rows[0]) {
        await tx
          .update(surveyReports)
          .set({ reportDate: new Date().toISOString().slice(0, 10) })
          .where(eq(surveyReports.id, reuse.rows[0].id));
        return reuse.rows[0].id;
      }

      const [row] = await tx
        .insert(surveyReports)
        .values({
          surveyorId: u.id,
          branchId: u.branchId,
          status: "draft",
          reportDate: new Date().toISOString().slice(0, 10),
        })
        .returning({ id: surveyReports.id });

      return row.id;
    },
  );

  invalidateDashboardStatsCache();
  return id;
}

export async function saveReportHeader(reportId: string, input: unknown) {
  return safe(async () => {
    const user = await requireUser();
    const restrictedBranchId = getSupervisorBranchRestriction(user);
    const parsed = draftHeaderSchema.parse(input);

    const savedVersion = await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const [existing] = await tx
          .select()
          .from(surveyReports)
          .where(eq(surveyReports.id, reportId))
          .limit(1);

        if (!existing) throw new UserError("Report not found");
        if (existing.status !== "draft") {
          throw new UserError("This report is finalized and can no longer be edited.");
        }
        if (existing.surveyorId !== user.id && user.role === "surveyor") {
          throw new UserError("You don't have permission to change this report.");
        }
        if (restrictedBranchId != null && existing.branchId !== restrictedBranchId) {
          throw new UserError("You can only modify reports in your assigned branch.");
        }

        const currentVersion = Number(existing.version ?? 1);
        if (parsed.expectedVersion != null && parsed.expectedVersion !== currentVersion) {
          throw new UserError(
            "This report was updated elsewhere. Refresh to load the latest draft.",
          );
        }

        const t = (v: string | null | undefined) => (v === undefined ? undefined : v || null);
        const patch = {
          coverage: parsed.coverage,
          reportDate: parsed.reportDate || undefined,
          branchId: user.role === "admin" ? (parsed.branchId ?? undefined) : undefined,
          vehicleType: t(parsed.vehicleType),
          plateNo: t(parsed.plateNo),
          manufactureYear: parsed.manufactureYear,
          engineNo: t(parsed.engineNo),
          chassisNo: t(parsed.chassisNo),
          model: t(parsed.model),
          printLang: parsed.printLang,
          remarks: t(parsed.remarks),
          claimRef: t(parsed.claimRef),
        };
        const set = Object.fromEntries(
          Object.entries(patch).filter(([, v]) => v !== undefined),
        );
        if (Object.keys(set).length > 0) {
          const nextVersion = currentVersion + 1;
          await tx
            .update(surveyReports)
            .set({ ...set, version: nextVersion })
            .where(eq(surveyReports.id, reportId));
          return nextVersion;
        }
        return currentVersion;
      },
    );

    revalidateReportPaths(reportId);
    return { ok: true as const, version: savedVersion };
  });
}

export async function deleteDraftReport(reportId: string) {
  return safe(async () => {
    const user = await requireUser();
    const restrictedBranchId = getSupervisorBranchRestriction(user);

    await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const [r] = await tx
          .select()
          .from(surveyReports)
          .where(eq(surveyReports.id, reportId))
          .limit(1);

        if (!r) throw new UserError("Report not found");
        if (r.status !== "draft") {
          throw new UserError("Only draft reports can be discarded.");
        }
        if (user.role === "surveyor" && r.surveyorId !== user.id) {
          throw new UserError("You don't have permission to delete this report.");
        }
        if (restrictedBranchId != null && r.branchId !== restrictedBranchId) {
          throw new UserError("You can only delete reports in your assigned branch.");
        }

        await tx.delete(surveyReports).where(eq(surveyReports.id, reportId));
      },
    );

    revalidateReportPaths(reportId);
    return { ok: true as const };
  });
}

export async function finalizeReport(reportId: string) {
  return safe(async () => {
    const user = await requireUser();
    const restrictedBranchId = getSupervisorBranchRestriction(user);

    await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const [r] = await tx
          .select()
          .from(surveyReports)
          .where(eq(surveyReports.id, reportId))
          .limit(1);

        if (!r) throw new UserError("Report not found");
        if (r.status !== "draft") throw new UserError("This report is not a draft.");
        if (user.role === "surveyor" && r.surveyorId !== user.id) {
          throw new UserError("You don't have permission to change this report.");
        }
        if (restrictedBranchId != null && r.branchId !== restrictedBranchId) {
          throw new UserError("You can only finalize reports in your assigned branch.");
        }

        const missing = missingHeaderFields(r);
        if (missing.length > 0) {
          throw new UserError(
            "Complete the vehicle details first: " +
              missing.map((k) => HEADER_LABELS[k] ?? k).join(", "),
          );
        }

        await tx.execute(
          sql`SELECT finalize_report(${reportId}::uuid, ${user.id}::uuid)`,
        );
      },
    );

    revalidateReportPaths(reportId);
    return { ok: true as const };
  });
}

export async function voidReport(reportId: string, reason: string) {
  return safe(async () => {
    const user = await requireUser();
    if (!can(user.role, "reports.void")) {
      throw new UserError("Only supervisors and admins can void a report.");
    }
    const restrictedBranchId = getSupervisorBranchRestriction(user);

    const why = String(reason ?? "").replace(/\s+/g, " ").trim();
    if (why.length < 3) {
      throw new UserError("Please give a reason for voiding this report.");
    }
    if (why.length > 300) {
      throw new UserError("The reason is too long (300 characters at most).");
    }

    await withActor({ id: user.id, email: user.email }, async (tx) => {
      const [r] = await tx
        .select()
        .from(surveyReports)
        .where(eq(surveyReports.id, reportId))
        .limit(1);
      if (!r) throw new UserError("Report not found");
      if (restrictedBranchId != null && r.branchId !== restrictedBranchId) {
        throw new UserError("You can only void reports in your assigned branch.");
      }
      if (r.status === "void") throw new UserError("This report is already void.");
      if (r.status !== "finalized") {
        throw new UserError(
          "Only finalized reports can be voided. A draft can be discarded instead.",
        );
      }
      await tx
        .update(surveyReports)
        .set({ status: "void", voidReason: why, version: Number(r.version ?? 1) + 1 })
        .where(eq(surveyReports.id, reportId));
    });

    revalidateReportPaths(reportId);
    return { ok: true as const };
  });
}

export async function reopenReport(reportId: string, reason?: string) {
  return safe(async () => {
    const user = await requireUser();
    if (!can(user.role, "reports.reopen")) {
      throw new UserError("You don't have permission to reopen reports.");
    }
    const restrictedBranchId = getSupervisorBranchRestriction(user);

    const cleanReason =
      typeof reason === "string"
        ? reason.replace(/\s+/g, " ").trim().slice(0, 300) || null
        : null;

    await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const [r] = await tx
          .select()
          .from(surveyReports)
          .where(eq(surveyReports.id, reportId))
          .limit(1);

        if (!r) throw new UserError("Report not found");
        if (r.status !== "finalized") {
          throw new UserError("Only finalized reports can be reopened");
        }
        if (user.role === "surveyor" && r.surveyorId !== user.id) {
          throw new UserError("You can only reopen your own reports");
        }
        if (restrictedBranchId != null && r.branchId !== restrictedBranchId) {
          throw new UserError("You can only reopen reports in your assigned branch.");
        }

        const currentItems = await tx
          .select()
          .from(reportItems)
          .where(eq(reportItems.reportId, reportId))
          .orderBy(asc(reportItems.action), asc(reportItems.position));

        const prevRevisionNo = Number(r.revisionNo ?? 0);
        const nextRevisionNo = prevRevisionNo + 1;
        const rootId = r.revisionOf ?? r.id;

        const snapshotPayload: Record<string, unknown> = {
          report: {
            id: r.id,
            reportNo: r.reportNo,
            claimRef: r.claimRef,
            branchId: r.branchId,
            surveyorId: r.surveyorId,
            coverage: r.coverage,
            reportDate: r.reportDate,
            vehicleType: r.vehicleType,
            plateNo: r.plateNo,
            manufactureYear: r.manufactureYear,
            engineNo: r.engineNo,
            chassisNo: r.chassisNo,
            model: r.model,
            printLang: r.printLang,
            remarks: r.remarks,
            revisionNo: prevRevisionNo,
            finalizedAt: r.finalizedAt ? new Date(r.finalizedAt).toISOString() : null,
            finalizedBy: r.finalizedBy,
          },
          itemCounts: {
            replace: currentItems.filter((it) => it.action === "replace").length,
            repair: currentItems.filter((it) => it.action === "repair").length,
            salvage: currentItems.filter((it) => it.action === "replace" && it.isRecovery).length,
          },
          items: currentItems.map((it) => ({
            id: it.id,
            action: it.action,
            position: it.position,
            partId: it.partId,
            names: it.names,
            condition: it.condition,
            origin: it.origin,
            isRecovery: it.isRecovery,
            quantity: it.quantity,
            remark: it.remark,
          })),
        };

        if (!isUsingMockDb()) {
          await tx.execute(sql`SAVEPOINT awash_rev_snapshot`);
        }
        try {
          await tx.insert(reportRevisions).values({
            reportId,
            revisionNo: nextRevisionNo,
            reportNo: r.reportNo,
            reason: cleanReason,
            reopenedBy: user.id,
            snapshot: snapshotPayload,
          });
          if (!isUsingMockDb()) {
            await tx.execute(sql`RELEASE SAVEPOINT awash_rev_snapshot`);
          }
        } catch (err) {
          if (!isUsingMockDb()) {
            await tx.execute(sql`ROLLBACK TO SAVEPOINT awash_rev_snapshot`);
          }
          const details = formatErrorDetails(err);
          recordErrorLog({
            level: "warn",
            source: "reopen-report",
            message: `Skipped revision snapshot insert (run migration 0008): ${details.message}`,
            userId: user.id,
            userEmail: user.email,
          });
        }

        await tx
          .update(surveyReports)
          .set({
            status: "draft",
            finalizedAt: null,
            finalizedBy: null,
            revisionNo: nextRevisionNo,
            revisionOf: rootId,
          })
          .where(eq(surveyReports.id, reportId));
      },
    );

    revalidateReportPaths(reportId);
    return { ok: true as const };
  });
}