"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { reportItems, surveyReports } from "~db/schema";
import { requireUser } from "@/server/permissions";
import { withActor, type Tx } from "@/server/audit";
import { newItemSchema } from "@/lib/zod";
import { UserError } from "@/lib/action-result";
import { safe } from "@/server/action-utils";

<<<<<<< HEAD
/** Trim names and drop empty languages (a custom part may be typed in only one language). */
function cleanNames(n: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(n ?? {})) {
    const t = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (t) out[k] = t;
  }
  if (Object.keys(out).length === 0) throw new UserError("Enter a name for the part.");
  return out;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ensureEditable(
  tx: Tx,
  reportId: string,
  user: { id: string; role: string },
) {
=======
async function ensureEditable(tx: Tx, reportId: string, user: Awaited<ReturnType<typeof requireUser>>) {
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
  const [r] = await tx
    .select({
      status: surveyReports.status,
      surveyorId: surveyReports.surveyorId,
    })
    .from(surveyReports)
    .where(eq(surveyReports.id, reportId))
    .limit(1);
<<<<<<< HEAD
  if (!r) throw new UserError("Report not found");
  // surveyors may only touch their own reports
  if (user.role === "surveyor" && r.surveyorId !== user.id) throw new UserError("You don't have permission to change this report.");
  if (r.status !== "draft") throw new UserError("Report is not editable");
=======
  if (!r) throw new Error("Report not found");
  if (r.status !== "draft") throw new Error("Report is not editable");
  if (user.role === "surveyor" && r.surveyorId !== user.id) throw new Error("Forbidden");
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
  return r;
}

async function renumber(
  tx: Tx,
  reportId: string,
  action: "replace" | "repair",
) {
  const rows = await tx
    .select({ id: reportItems.id })
    .from(reportItems)
    .where(
      and(eq(reportItems.reportId, reportId), eq(reportItems.action, action)),
    )
    .orderBy(reportItems.position);

  for (let i = 0; i < rows.length; i++) {
    await tx
      .update(reportItems)
      .set({ position: i + 1 })
      .where(eq(reportItems.id, rows[i].id));
  }
}

async function addItemImpl(input: unknown) {
  const user = await requireUser();
  const data = newItemSchema.parse(input);

  const row = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const r = await ensureEditable(tx, data.reportId, user);
<<<<<<< HEAD
      if (r.surveyorId !== user.id && user.role === "surveyor") {
        throw new UserError("You don't have permission to change this report.");
      }

=======
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      const [{ nextPos }] = await tx
        .select({
          nextPos: sql<number>`coalesce(max(${reportItems.position}), 0) + 1`,
        })
        .from(reportItems)
        .where(
          and(
            eq(reportItems.reportId, data.reportId),
            eq(reportItems.action, data.action),
          ),
        );

      const [inserted] = await tx
        .insert(reportItems)
        .values({
          reportId: data.reportId,
          action: data.action,
          position: nextPos,
          partId: data.partId,
          names: cleanNames(data.names),
          isRecovery: data.action === "replace" ? data.isRecovery : false,
          quantity: data.quantity,
          remark: data.remark ?? null,
          condition: data.action === "replace" ? data.condition ?? null : null,
          origin: data.action === "replace" ? data.origin ?? null : null,
        })
        .returning();

      return inserted;
    },
  );

  revalidatePath(`/reports/${data.reportId}`);
  return row;
}

async function removeItemImpl(itemId: string) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [row] = await tx
        .select()
        .from(reportItems)
        .where(eq(reportItems.id, itemId))
        .limit(1);
      if (!row) return { ok: true as const, reportId: null as string | null };

      await ensureEditable(tx, row.reportId, user);
      await tx.delete(reportItems).where(eq(reportItems.id, itemId));
      await renumber(tx, row.reportId, row.action);
      return { ok: true as const, reportId: row.reportId };
    },
  );

  if (result.reportId) revalidatePath(`/reports/${result.reportId}`);
  return result;
}

async function toggleRecoveryImpl(itemId: string, value: boolean) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [row] = await tx
        .select()
        .from(reportItems)
        .where(eq(reportItems.id, itemId))
        .limit(1);
<<<<<<< HEAD
      if (!row) throw new UserError("Not found");
=======
      if (!row) throw new Error("Not found");
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      await ensureEditable(tx, row.reportId, user);
      if (row.action !== "replace") {
        throw new UserError("Recovery only applies to replaced items");
      }
      await tx
        .update(reportItems)
        .set({ isRecovery: value })
        .where(eq(reportItems.id, itemId));
      return { ok: true as const, reportId: row.reportId };
    },
  );

  revalidatePath(`/reports/${result.reportId}`);
  return result;
}

async function updateItemDetailsImpl(
  itemId: string,
  values: {
    condition?: "new" | "used" | null;
    origin?: "genuine" | "local" | null;
    isRecovery?: boolean;
    remark?: string | null;
  },
) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [row] = await tx
        .select()
        .from(reportItems)
        .where(eq(reportItems.id, itemId))
        .limit(1);
<<<<<<< HEAD
      if (!row) throw new UserError("Item not found");
=======
      if (!row) throw new Error("Item not found");
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      await ensureEditable(tx, row.reportId, user);

      if (row.action === "replace" && !values.condition) {
        throw new UserError("Condition is required for replacement items");
      }

      await tx
        .update(reportItems)
        .set({
          condition: row.action === "replace" ? values.condition : null,
          origin: row.action === "replace" ? values.origin : null,
          isRecovery: row.action === "replace" ? values.isRecovery : false,
          remark: values.remark !== undefined ? values.remark || null : row.remark,
        })
        .where(eq(reportItems.id, itemId));
        
      return { ok: true as const, reportId: row.reportId };
    },
  );

  revalidatePath(`/reports/${result.reportId}`);
  return result;
}

async function moveItemImpl(
  itemId: string,
  to: "replace" | "repair",
  options?: {
    condition?: "new" | "used";
    origin?: "genuine" | "local" | null;
    isRecovery?: boolean;
  },
) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const [row] = await tx
        .select()
        .from(reportItems)
        .where(eq(reportItems.id, itemId))
        .limit(1);
      if (!row) throw new UserError("Not found");
      if (row.action === to)
        return { ok: true as const, reportId: row.reportId };
      await ensureEditable(tx, row.reportId, user);

      const [{ nextPos }] = await tx
        .select({
          nextPos: sql<number>`coalesce(max(${reportItems.position}), 0) + 1`,
        })
        .from(reportItems)
        .where(
          and(
            eq(reportItems.reportId, row.reportId),
            eq(reportItems.action, to),
          ),
        );

      await tx
        .update(reportItems)
        .set({
          action: to,
          position: nextPos,
          isRecovery:
            to === "replace" ? options?.isRecovery ?? row.isRecovery : false,
          condition:
            to === "replace"
              ? row.condition ?? options?.condition ?? "new"
              : null,
          origin:
            to === "replace" ? row.origin ?? options?.origin ?? null : null,
        })
        .where(eq(reportItems.id, itemId));

      await renumber(tx, row.reportId, "replace");
      await renumber(tx, row.reportId, "repair");
      return { ok: true as const, reportId: row.reportId };
    },
  );

  revalidatePath(`/reports/${result.reportId}`);
  return result;
}

async function bulkDeleteItemsImpl(ids: string[]) {
  const user = await requireUser();
  if (ids.length === 0) return { ok: true as const };

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
<<<<<<< HEAD
      const [first] = await tx
        .select()
        .from(reportItems)
        .where(eq(reportItems.id, ids[0]))
        .limit(1);
      if (!first) return { ok: true as const, reportId: null as string | null };
      await ensureEditable(tx, first.reportId, user);

      await tx
        .delete(reportItems)
        .where(and(inArray(reportItems.id, ids), eq(reportItems.reportId, first.reportId)));

      if (first) {
        await renumber(tx, first.reportId, "replace");
        await renumber(tx, first.reportId, "repair");
=======
      const rows = await tx.select().from(reportItems).where(inArray(reportItems.id, ids));
      if (rows.length !== new Set(ids).size) throw new Error("One or more items were not found");
      const reportId = rows[0]?.reportId ?? null;
      if (rows.some((row) => row.reportId !== reportId)) throw new Error("Bulk operations must target a single report");
      if (reportId) await ensureEditable(tx, reportId, user);
      await tx.delete(reportItems).where(inArray(reportItems.id, ids));
      if (reportId) {
        await renumber(tx, reportId, "replace");
        await renumber(tx, reportId, "repair");
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      }
      return { ok: true as const, reportId };
    },
  );

  if (result.reportId) revalidatePath(`/reports/${result.reportId}`);
  return result;
}

async function bulkMoveItemsImpl(
  ids: string[],
  to: "replace" | "repair",
  options?: {
    condition?: "new" | "used";
    origin?: "genuine" | "local" | null;
    isRecovery?: boolean;
  },
) {
  const user = await requireUser();
  if (ids.length === 0) return { ok: true as const };

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const rows = await tx.select().from(reportItems).where(inArray(reportItems.id, ids));
      if (rows.length !== new Set(ids).size) throw new Error("One or more items were not found");
      const first = rows[0];
      if (!first) return { ok: true as const, reportId: null as string | null };
<<<<<<< HEAD
=======
      if (rows.some((row) => row.reportId !== first.reportId)) throw new Error("Bulk operations must target a single report");
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      await ensureEditable(tx, first.reportId, user);

      const [{ nextPos }] = await tx
        .select({
          nextPos: sql<number>`coalesce(max(${reportItems.position}), 0)`,
        })
        .from(reportItems)
        .where(
          and(
            eq(reportItems.reportId, first.reportId),
            eq(reportItems.action, to),
          ),
        );

<<<<<<< HEAD
      const rows = await tx
        .select()
        .from(reportItems)
        .where(and(inArray(reportItems.id, ids), eq(reportItems.reportId, first.reportId)));

=======
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      let pos = nextPos;
      for (const r of rows) {
        pos += 1;
        await tx
          .update(reportItems)
          .set({
            action: to,
            position: pos,
            isRecovery:
              to === "replace" ? options?.isRecovery ?? r.isRecovery : false,
            condition:
              to === "replace"
                ? r.condition ?? options?.condition ?? "new"
                : null,
            origin:
              to === "replace" ? r.origin ?? options?.origin ?? null : null,
          })
          .where(eq(reportItems.id, r.id));
      }

      await renumber(tx, first.reportId, "replace");
      await renumber(tx, first.reportId, "repair");
      return { ok: true as const, reportId: first.reportId };
    },
  );

  if (result.reportId) revalidatePath(`/reports/${result.reportId}`);
  return result;
}

async function bulkSetRecoveryImpl(ids: string[], value: boolean) {
  const user = await requireUser();
  if (ids.length === 0) return { ok: true as const };

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      const rows = await tx.select().from(reportItems).where(inArray(reportItems.id, ids));
      if (rows.length !== new Set(ids).size) throw new Error("One or more items were not found");
      const first = rows[0];
      if (!first) return { ok: true as const, reportId: null as string | null };
<<<<<<< HEAD
=======
      if (rows.some((row) => row.reportId !== first.reportId || row.action !== "replace")) {
        throw new Error("Recovery updates require replacement items from one report");
      }
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      await ensureEditable(tx, first.reportId, user);

      await tx
        .update(reportItems)
        .set({ isRecovery: value })
        .where(
          and(
            inArray(reportItems.id, ids),
            eq(reportItems.reportId, first.reportId),
            eq(reportItems.action, "replace"),
          ),
        );

      return { ok: true as const, reportId: first.reportId };
    },
  );

  if (result.reportId) revalidatePath(`/reports/${result.reportId}`);
  return result;
}

async function reorderItemsImpl(
  reportId: string,
  action: "replace" | "repair",
  orderedIds: string[],
) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      await ensureEditable(tx, reportId, user);
<<<<<<< HEAD
=======
      if (new Set(orderedIds).size !== orderedIds.length) {
        throw new Error("Duplicate item IDs are not allowed");
      }
      const matchingItems = await tx
        .select({ id: reportItems.id })
        .from(reportItems)
        .where(and(
          eq(reportItems.reportId, reportId),
          eq(reportItems.action, action),
          inArray(reportItems.id, orderedIds),
        ));
      if (matchingItems.length !== orderedIds.length) {
        throw new Error("Reorder items must belong to the selected report and action");
      }
>>>>>>> 665c98611bd30556420ccdb5f5a3e61f135ad83f
      for (let i = 0; i < orderedIds.length; i++) {
        await tx
          .update(reportItems)
          .set({ position: 10000 + i })
          .where(and(eq(reportItems.id, orderedIds[i]), eq(reportItems.reportId, reportId)));
      }
      for (let i = 0; i < orderedIds.length; i++) {
        await tx
          .update(reportItems)
          .set({ position: i + 1 })
          .where(and(eq(reportItems.id, orderedIds[i]), eq(reportItems.reportId, reportId)));
      }
      return { ok: true as const };
    },
  );

  revalidatePath(`/reports/${reportId}`);
  return result;
}

async function restoreItemsImpl(
  reportId: string,
  snapshot: Array<{
    id: string;
    action: "replace" | "repair";
    position: number;
    partId: string | null;
    names: Record<string, string>;
    isRecovery: boolean;
    quantity: number;
    remark: string | null;
    condition: "new" | "used" | null;
    origin: "genuine" | "local" | null;
  }>,
) {
  const user = await requireUser();

  const result = await withActor(
    { id: user.id, email: user.email },
    async (tx) => {
      await ensureEditable(tx, reportId, user);
      await tx.delete(reportItems).where(eq(reportItems.reportId, reportId));

      if (snapshot.length > 0) {
        await tx.insert(reportItems).values(
          snapshot.map((s) => ({
            ...(UUID_RE.test(s.id) ? { id: s.id } : {}),
            reportId,
            action: s.action,
            position: s.position,
            partId: s.partId,
            names: s.names,
            isRecovery: s.isRecovery,
            quantity: s.quantity,
            remark: s.remark,
            condition: s.action === "replace" ? s.condition : null,
            origin: s.action === "replace" ? s.origin : null,
          })),
        );
      }
      return { ok: true as const };
    },
  );

  revalidatePath(`/reports/${reportId}`);
  return result;
}

// ---- public server actions: expected failures come back as { ok:false, error } ----
export async function addItem(...args: Parameters<typeof addItemImpl>) {
  return safe(() => addItemImpl(...args));
}

export async function removeItem(...args: Parameters<typeof removeItemImpl>) {
  return safe(() => removeItemImpl(...args));
}

export async function toggleRecovery(...args: Parameters<typeof toggleRecoveryImpl>) {
  return safe(() => toggleRecoveryImpl(...args));
}

export async function updateItemDetails(...args: Parameters<typeof updateItemDetailsImpl>) {
  return safe(() => updateItemDetailsImpl(...args));
}

export async function moveItem(...args: Parameters<typeof moveItemImpl>) {
  return safe(() => moveItemImpl(...args));
}

export async function bulkDeleteItems(...args: Parameters<typeof bulkDeleteItemsImpl>) {
  return safe(() => bulkDeleteItemsImpl(...args));
}

export async function bulkMoveItems(...args: Parameters<typeof bulkMoveItemsImpl>) {
  return safe(() => bulkMoveItemsImpl(...args));
}

export async function bulkSetRecovery(...args: Parameters<typeof bulkSetRecoveryImpl>) {
  return safe(() => bulkSetRecoveryImpl(...args));
}

export async function reorderItems(...args: Parameters<typeof reorderItemsImpl>) {
  return safe(() => reorderItemsImpl(...args));
}

export async function restoreItems(...args: Parameters<typeof restoreItemsImpl>) {
  return safe(() => restoreItemsImpl(...args));
}

