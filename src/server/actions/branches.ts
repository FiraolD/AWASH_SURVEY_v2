"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { branches } from "~db/schema";
import { UserError, type ActionResult } from "@/lib/action-result";
import { safe } from "@/server/action-utils";
import { withActor } from "@/server/audit";
import { requireRole } from "@/server/permissions";
import { invalidateBranchesCache } from "@/server/queries/branches";

const input = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "Code must be 2–8 letters or digits"),
  en: z.string().trim().min(1, "Enter the English name").max(120),
  am: z.string().trim().min(1, "Enter the Amharic name").max(120),
});

const refresh = () => {
  invalidateBranchesCache();
  revalidatePath("/[locale]/admin/branches", "page");
};

export async function createBranch(data: { code: string; en: string; am: string }): Promise<ActionResult> {
  return safe(async () => {
    const actor = await requireRole("admin");
    const v = input.parse(data);
    await withActor({ id: actor.id, email: actor.email ?? "" }, async (tx) => {
      await tx.insert(branches).values({ code: v.code, names: { en: v.en, am: v.am }, isActive: true });
    });
    refresh();
  });
}

export async function updateBranch(id: number, data: { code: string; en: string; am: string }): Promise<ActionResult> {
  return safe(async () => {
    const actor = await requireRole("admin");
    const v = input.parse(data);
    await withActor({ id: actor.id, email: actor.email ?? "" }, async (tx) => {
      const [b] = await tx.select().from(branches).where(eq(branches.id, id)).limit(1);
      if (!b) throw new UserError("Branch not found.");

      // the code is part of printed report numbers, so it is frozen once reports exist
      if (v.code !== b.code) {
        const used = await tx.execute<{ n: number }>(
          sql`select (select count(*) from survey_reports where branch_id = ${id}) + (select count(*) from report_counters where branch_id = ${id}) as n`,
        );
        if (Number(used.rows[0]?.n) > 0)
          throw new UserError("This code is used by existing reports and cannot be changed. You can still rename the branch.");
      }
      await tx
        .update(branches)
        .set({ code: v.code, names: { ...b.names, en: v.en, am: v.am } })
        .where(eq(branches.id, id));
    });
    refresh();
  });
}

export async function setBranchActive(id: number, isActive: boolean): Promise<ActionResult> {
  return safe(async () => {
    const actor = await requireRole("admin");
    await withActor({ id: actor.id, email: actor.email ?? "" }, async (tx) => {
      if (!isActive) {
        const r = await tx.execute<{ users: number; others: number }>(sql`
          select (select count(*)::int from users where branch_id = ${id} and is_active) as users,
                 (select count(*)::int from branches where is_active and id <> ${id}) as others`);
        const { users, others } = r.rows[0] ?? { users: 0, others: 0 };
        if (users > 0)
          throw new UserError(`${users} active user${users === 1 ? " is" : "s are"} assigned to this branch. Move or deactivate them first.`);
        if (others === 0) throw new UserError("At least one active branch is required.");
      }
      await tx.update(branches).set({ isActive }).where(eq(branches.id, id));
    });
    refresh();
  });
}
