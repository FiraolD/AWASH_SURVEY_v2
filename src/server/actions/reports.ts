"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { surveyReports, users } from "~db/schema";
import { can, requireUser } from "@/server/permissions";
import { withActor } from "@/server/audit";
import {
  draftHeaderSchema,
  HEADER_LABELS,
  missingHeaderFields,
} from "@/lib/zod";

export async function createDraftReport(_userId: string, _branchId: number) {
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
<<<<<<< HEAD

      // Housekeeping: drop empty drafts nobody touched for 14 days (a few per call)
      await tx.execute(sql`
        delete from survey_reports
        where id in (
          select r.id from survey_reports r
          where r.status = 'draft' and r.created_at < now() - interval '14 days'
            and r.plate_no is null and r.chassis_no is null and r.vehicle_type is null
            and r.model is null and r.coverage is null
            and not exists (select 1 from report_items i where i.report_id = r.id)
          limit 50)`);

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
=======
      if (u.branchId == null) {
        throw new Error("Your account is not assigned to a branch. Contact an administrator.");
>>>>>>> b4942db47b3f8130aee3ded320445916b94947b6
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

  return id;
}

export async function saveReportHeader(reportId: string, input: unknown) {
  const user = await requireUser();
  const parsed = draftHeaderSchema.parse(input);

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [existing] = await tx
        .select()
        .from(surveyReports)
        .where(eq(surveyReports.id, reportId))
        .limit(1);

<<<<<<< HEAD
      if (!existing) throw new UserError("Report not found");
      if (existing.status !== "draft")
        throw new UserError("This report is finalized and can no longer be edited.");
      if (existing.surveyorId !== user.id && user.role === "surveyor")
        throw new UserError("You don't have permission to change this report.");

      const t = (v: string | undefined) => (v === undefined ? undefined : v || null);
      const patch = {
        coverage: parsed.coverage,
        reportDate: parsed.reportDate,
        branchId: parsed.branchId ?? undefined, // NOT NULL column: never cleared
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
      // drop keys that were not sent so we never overwrite data with "undefined"
      const set = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      if (Object.keys(set).length === 0) return;
=======
      if (!existing) throw new Error("Not found");
      if (existing.status !== "draft") throw new Error("Report is not editable");
      if (existing.surveyorId !== user.id && user.role === "surveyor") {
        throw new Error("Forbidden");
      }

      await tx
        .update(surveyReports)
        .set({
          coverage:        parsed.coverage ?? null,
          reportDate:      parsed.reportDate || existing.reportDate,
          branchId:        user.role === "admin" ? (parsed.branchId ?? existing.branchId) : existing.branchId,
          vehicleType:     parsed.vehicleType || null,
          plateNo:         parsed.plateNo || null,
          manufactureYear: parsed.manufactureYear ?? null,
          engineNo:        parsed.engineNo || null,
          chassisNo:       parsed.chassisNo || null,
          model:           parsed.model || null,
          printLang:       parsed.printLang,
          remarks:         parsed.remarks || null,
          claimRef:        parsed.claimRef || null,
        })
        .where(eq(surveyReports.id, reportId));
>>>>>>> b4942db47b3f8130aee3ded320445916b94947b6

      return { ok: true as const };
    },
  );

  revalidatePath(`/reports/${reportId}`);
  return result;
}

export async function finalizeReport(reportId: string) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [r] = await tx
        .select()
        .from(surveyReports)
        .where(eq(surveyReports.id, reportId))
        .limit(1);

<<<<<<< HEAD
      if (!r) throw new UserError("Report not found");
      if (r.status !== "draft") throw new UserError("This report is not a draft.");
      if (user.role === "surveyor" && r.surveyorId !== user.id)
        throw new UserError("You don't have permission to change this report.");

      const missing = missingHeaderFields(r);
      if (missing.length) {
        throw new UserError(
          "Complete the vehicle details first: " + missing.map((k) => HEADER_LABELS[k]).join(", "),
        );
=======
      if (!r) throw new Error("Not found");
      if (r.status !== "draft") throw new Error("Report is not draft");
      if (user.role === "surveyor" && r.surveyorId !== user.id) {
        throw new Error("Forbidden");
      }

      const missing = missingHeaderFields(r);
      if (missing.length > 0) {
        const labels = missing.map((k) => HEADER_LABELS[k] ?? k).join(", ");
        throw new Error(`Missing required fields: ${labels}`);
>>>>>>> b4942db47b3f8130aee3ded320445916b94947b6
      }

      // The PL/pgSQL function inherits app.user_id from this transaction,
      // so every write it performs (report status, parts.usage_count)
      // is attributed to the current user.
      await tx.execute(
        sql`SELECT finalize_report(${reportId}::uuid, ${user.id}::uuid)`,
      );
      return { ok: true as const };
    },
  );

  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/reports");
  return result;
}

export async function voidReport(reportId: string, reason: string) {
<<<<<<< HEAD
  return safe(async () => {
    const user = await requireUser();
    if (!can(user.role, "reports.void")) throw new UserError("Only supervisors and admins can void a report.");

    const why = String(reason ?? "").replace(/\s+/g, " ").trim();
    if (why.length < 3) throw new UserError("Please give a reason for voiding this report.");
    if (why.length > 300) throw new UserError("The reason is too long (300 characters at most).");
=======
  const user = await requireUser();
  if (user.role === "surveyor") throw new Error("Forbidden");
  if (!reason.trim()) throw new Error("Reason required");

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [report] = await tx
        .select({ id: surveyReports.id })
        .from(surveyReports)
        .where(eq(surveyReports.id, reportId))
        .limit(1);
      if (!report) throw new Error("Report not found");
      await tx
        .update(surveyReports)
        .set({ status: "void", voidReason: reason })
        .where(eq(surveyReports.id, reportId));
      return { ok: true as const };
    },
  );
>>>>>>> b4942db47b3f8130aee3ded320445916b94947b6

    await withActor({ id: user.id, email: user.email }, async (tx) => {
      const [r] = await tx.select().from(surveyReports).where(eq(surveyReports.id, reportId)).limit(1);
      if (!r) throw new UserError("Report not found");
      if (r.status === "void") throw new UserError("This report is already void.");
      if (r.status !== "finalized")
        throw new UserError("Only finalized reports can be voided. A draft can be discarded instead.");
      await tx.update(surveyReports).set({ status: "void", voidReason: why }).where(eq(surveyReports.id, reportId));
    });

    revalidatePath(`/reports/${reportId}`);
    revalidatePath("/reports");
    return { ok: true as const };
  });
}

export async function reopenReport(reportId: string) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [r] = await tx
        .select()
        .from(surveyReports)
        .where(eq(surveyReports.id, reportId))
        .limit(1);

      if (!r) throw new Error("Report not found");
      if (r.status !== "finalized") {
        throw new Error("Only finalized reports can be reopened");
      }
      if (user.role === "surveyor" && r.surveyorId !== user.id) {
        throw new Error("You can only reopen your own reports");
      }

      await tx
        .update(surveyReports)
        .set({
          status: "draft",
          finalizedAt: null,
          finalizedBy: null,
        })
        .where(eq(surveyReports.id, reportId));

      return { ok: true as const };
    },
  );

  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/reports");
  return result;
}