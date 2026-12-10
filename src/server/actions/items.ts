"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { reportItems, surveyReports } from "~db/schema";
import { UserError } from "@/lib/action-result";
import { safe } from "@/server/action-utils";
import { getSupervisorBranchRestriction, requireUser } from "@/server/permissions";
import { withActor, type Tx } from "@/server/audit";
import { invalidatePartsCache } from "@/server/queries/parts";
import { invalidateDashboardStatsCache } from "@/server/queries/reports";
import { maybeAutoPromoteOnItemInsert, normalizePartLabel } from "@/server/parts/autoPromote";
import { newItemSchema } from "@/lib/zod";

async function ensureEditable(
  tx: Tx,
  reportId: string,
  user: Awaited<ReturnType<typeof requireUser>>,
  bumpVersion = true,
) {
  const [r] = await tx
    .select({
      status: surveyReports.status,
      surveyorId: surveyReports.surveyorId,
      branchId: surveyReports.branchId,
      version: surveyReports.version,
    })
    .from(surveyReports)
    .where(eq(surveyReports.id, reportId))
    .limit(1);
  if (!r) throw new UserError("Report not found");
  if (r.status !== "draft") throw new UserError("Report is not editable");
  if (user.role === "surveyor" && r.surveyorId !== user.id) throw new UserError("Forbidden");
  const restrictedBranchId = getSupervisorBranchRestriction(user);
  if (restrictedBranchId != null && r.branchId !== restrictedBranchId) {
    throw new UserError("You can only modify reports in your assigned branch.");
  }
  if (bumpVersion) {
    await tx
      .update(surveyReports)
      .set({ version: Number(r.version ?? 1) + 1 })
      .where(eq(surveyReports.id, reportId));
  }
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

export async function addItem(input: unknown) {
  return safe(async () => {
    const user = await requireUser();
    const data = newItemSchema.parse(input);

    const normalizedNames: Record<string, string> =
      data.partId === null
        ? Object.fromEntries(
            Object.entries(data.names)
              .map(([k, v]) => [k, normalizePartLabel(v)] as const)
              .filter(([, v]) => v.length > 0),
          )
        : data.names;

    const { row, autoPromoted } = await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        await ensureEditable(tx, data.reportId, user);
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
            names: normalizedNames,
            isRecovery: data.action === "replace" ? data.isRecovery : false,
            quantity: data.quantity,
            remark: data.remark ?? null,
            condition: data.action === "replace" ? data.condition ?? null : null,
            origin: data.action === "replace" ? data.origin ?? null : null,
          })
          .returning();

        let promoted = false;
        let resolvedPartId = inserted.partId;
        if (data.partId === null) {
          const auto = await maybeAutoPromoteOnItemInsert(tx, user.id, normalizedNames);
          if (auto.promoted && auto.partId) {
            promoted = true;
            resolvedPartId = auto.partId;
          }
        }

        return {
          row: { ...inserted, partId: resolvedPartId },
          autoPromoted: promoted,
        };
      },
    );

    if (data.partId === null || autoPromoted) {
      invalidatePartsCache();
    }
    if (autoPromoted) {
      revalidatePath("/[locale]/admin/parts", "page");
      revalidatePath("/[locale]/admin/custom-parts", "page");
    }
    invalidateDashboardStatsCache();
    revalidatePath(`/reports/${data.reportId}`);
    return row;
  });
}

export async function removeItem(itemId: string) {
  return safe(async () => {
    const user = await requireUser();

    const result = await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const [row] = await tx
          .select()
          .from(reportItems)
          .where(eq(reportItems.id, itemId))
          .limit(1);
        if (!row) return { reportId: null as string | null };

        await ensureEditable(tx, row.reportId, user);
        await tx.delete(reportItems).where(eq(reportItems.id, itemId));
        await renumber(tx, row.reportId, row.action);
        return { reportId: row.reportId };
      },
    );

    if (result.reportId) {
      invalidatePartsCache();
      invalidateDashboardStatsCache();
      revalidatePath(`/reports/${result.reportId}`);
    }
    return result;
  });
}

export async function toggleRecovery(itemId: string, value: boolean) {
  return safe(async () => {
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
        await ensureEditable(tx, row.reportId, user);
        if (row.action !== "replace") {
          throw new UserError("Recovery only applies to replaced items");
        }
        await tx
          .update(reportItems)
          .set({ isRecovery: value })
          .where(eq(reportItems.id, itemId));
        return { reportId: row.reportId };
      },
    );

    revalidatePath(`/reports/${result.reportId}`);
    return result;
  });
}

export async function updateItemDetails(
  itemId: string,
  values: {
    condition?: "new" | "used" | null;
    origin?: "genuine" | "local" | null;
    isRecovery?: boolean;
    remark?: string | null;
  },
) {
  return safe(async () => {
    const user = await requireUser();

    const result = await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const [row] = await tx
          .select()
          .from(reportItems)
          .where(eq(reportItems.id, itemId))
          .limit(1);
        if (!row) throw new UserError("Item not found");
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

        return { reportId: row.reportId };
      },
    );

    revalidatePath(`/reports/${result.reportId}`);
    revalidatePath(`/en/reports/${result.reportId}`);
    revalidatePath(`/am/reports/${result.reportId}`);
    revalidatePath(`/om/reports/${result.reportId}`);
    return result;
  });
}

export async function moveItem(
  itemId: string,
  to: "replace" | "repair",
  options?: {
    condition?: "new" | "used";
    origin?: "genuine" | "local" | null;
    isRecovery?: boolean;
  },
) {
  return safe(async () => {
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
        if (row.action === to) {
          return { reportId: row.reportId };
        }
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
        return { reportId: row.reportId };
      },
    );

    revalidatePath(`/reports/${result.reportId}`);
    return result;
  });
}

export async function bulkDeleteItems(ids: string[]) {
  return safe(async () => {
    const user = await requireUser();
    if (ids.length === 0) return { reportId: null as string | null };

    const result = await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const rows = await tx.select().from(reportItems).where(inArray(reportItems.id, ids));
        if (rows.length !== new Set(ids).size) throw new UserError("One or more items were not found");
        const reportId = rows[0]?.reportId ?? null;
        if (rows.some((row) => row.reportId !== reportId)) {
          throw new UserError("Bulk operations must target a single report");
        }
        if (reportId) await ensureEditable(tx, reportId, user);
        await tx.delete(reportItems).where(inArray(reportItems.id, ids));
        if (reportId) {
          await renumber(tx, reportId, "replace");
          await renumber(tx, reportId, "repair");
        }
        return { reportId };
      },
    );

    if (result.reportId) {
      invalidatePartsCache();
      invalidateDashboardStatsCache();
      revalidatePath(`/reports/${result.reportId}`);
    }
    return result;
  });
}

export async function bulkMoveItems(
  ids: string[],
  to: "replace" | "repair",
  options?: {
    condition?: "new" | "used";
    origin?: "genuine" | "local" | null;
    isRecovery?: boolean;
  },
) {
  return safe(async () => {
    const user = await requireUser();
    if (ids.length === 0) return { reportId: null as string | null };

    const result = await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const rows = await tx.select().from(reportItems).where(inArray(reportItems.id, ids));
        if (rows.length !== new Set(ids).size) throw new UserError("One or more items were not found");
        const first = rows[0];
        if (!first) return { reportId: null as string | null };
        if (rows.some((row) => row.reportId !== first.reportId)) {
          throw new UserError("Bulk operations must target a single report");
        }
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
        return { reportId: first.reportId };
      },
    );

    if (result.reportId) revalidatePath(`/reports/${result.reportId}`);
    return result;
  });
}

export async function bulkSetRecovery(ids: string[], value: boolean) {
  return safe(async () => {
    const user = await requireUser();
    if (ids.length === 0) return { reportId: null as string | null };

    const result = await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        const rows = await tx.select().from(reportItems).where(inArray(reportItems.id, ids));
        if (rows.length !== new Set(ids).size) throw new UserError("One or more items were not found");
        const first = rows[0];
        if (!first) return { reportId: null as string | null };
        if (rows.some((row) => row.reportId !== first.reportId || row.action !== "replace")) {
          throw new UserError("Recovery updates require replacement items from one report");
        }
        await ensureEditable(tx, first.reportId, user);

        await tx
          .update(reportItems)
          .set({ isRecovery: value })
          .where(
            and(
              inArray(reportItems.id, ids),
              eq(reportItems.action, "replace"),
            ),
          );

        return { reportId: first.reportId };
      },
    );

    if (result.reportId) revalidatePath(`/reports/${result.reportId}`);
    return result;
  });
}

export async function reorderItems(
  reportId: string,
  action: "replace" | "repair",
  orderedIds: string[],
) {
  return safe(async () => {
    const user = await requireUser();

    await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        await ensureEditable(tx, reportId, user);
        if (new Set(orderedIds).size !== orderedIds.length) {
          throw new UserError("Duplicate item IDs are not allowed");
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
          throw new UserError("Reorder items must belong to the selected report and action");
        }
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(reportItems)
            .set({ position: 10000 + i })
            .where(eq(reportItems.id, orderedIds[i]));
        }
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(reportItems)
            .set({ position: i + 1 })
            .where(eq(reportItems.id, orderedIds[i]));
        }
      },
    );

    revalidatePath(`/reports/${reportId}`);
  });
}

export async function restoreItems(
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
  return safe(async () => {
    const user = await requireUser();

    await withActor(
      { id: user.id, email: user.email },
      async (tx) => {
        await ensureEditable(tx, reportId, user);
        await tx.delete(reportItems).where(eq(reportItems.reportId, reportId));

        if (snapshot.length > 0) {
          await tx.insert(reportItems).values(
            snapshot.map((s) => ({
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
      },
    );

    revalidatePath(`/reports/${reportId}`);
  });
}