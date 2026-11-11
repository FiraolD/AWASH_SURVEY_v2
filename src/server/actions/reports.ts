"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { surveyReports, users } from "~db/schema";
import { requireUser } from "@/server/permissions";
import { withActor } from "@/server/audit";
import { draftHeaderSchema, missingHeaderFields, HEADER_LABELS } from "@/lib/zod";
import { UserError } from "@/lib/action-result";
import { safe } from "@/server/action-utils";

export async function createDraftReport(_userId: string, _branchId: number) {
  const user = await requireUser();

  const id = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [u] = await tx
        .select({ id: users.id, branchId: users.branchId })
        .from(users)
<<<<<<< HEAD
        .where(eq(users.id, user.id)) // always the signed-in user, never a client-supplied id
=======
        .where(eq(users.id, user.id))
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
        .limit(1);

      if (!u) {
        throw new UserError(
          "Your session is out of date. Please sign out and sign in again.",
        );
      }
      if (u.branchId == null) {
        throw new Error("Your account is not assigned to a branch. Contact an administrator.");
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
  return safe(async () => {
    const user = await requireUser();
    const parsed = draftHeaderSchema.parse(input); // lenient: a draft may be half-filled

    await withActor({ id: user.id, email: user.email }, async (tx) => {
      const [existing] = await tx
        .select()
        .from(surveyReports)
        .where(eq(surveyReports.id, reportId))
        .limit(1);

      if (!existing) throw new UserError("Report not found");
      if (existing.status !== "draft")
        throw new UserError("This report is finalized and can no longer be edited.");
      if (existing.surveyorId !== user.id && user.role === "surveyor")
        throw new UserError("You don't have permission to change this report.");

<<<<<<< HEAD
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
      await tx
        .update(surveyReports)
        .set({
          coverage:        parsed.coverage ?? null,
          reportDate:      parsed.reportDate,
          branchId:        user.role === "admin" ? parsed.branchId : existing.branchId,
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
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f

      await tx.update(surveyReports).set(set).where(eq(surveyReports.id, reportId));
    });

    return { ok: true as const }; // no revalidatePath: this runs on every autosave
  });
}

export async function finalizeReport(reportId: string) {
  return safe(async () => {
    const user = await requireUser();

    await withActor({ id: user.id, email: user.email }, async (tx) => {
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
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      }

      // The PL/pgSQL function inherits app.user_id from this transaction,
      // so every write it performs is attributed to the current user.
      await tx.execute(sql`SELECT finalize_report(${reportId}::uuid, ${user.id}::uuid)`);
    });

    revalidatePath(`/reports/${reportId}`);
    revalidatePath("/reports");
    return { ok: true as const };
  });
}

export async function voidReport(reportId: string, reason: string) {
  const user = await requireUser();
  if (user.role === "surveyor") throw new UserError("You don't have permission to do this.");
  if (!reason.trim()) throw new UserError("Reason required");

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

  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/reports");
  return result;
}

async function reopenReportImpl(reportId: string) {
  const user = await requireUser();

  const result = await withActor(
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

export async function reopenReport(reportId: string) {
  return safe(() => reopenReportImpl(reportId));
}
