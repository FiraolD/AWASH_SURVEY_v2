import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "~db/index";
import { branches } from "~db/schema";

export async function listBranches() {
  return db.select().from(branches).where(eq(branches.isActive, true)).orderBy(asc(branches.code));
}

/** Every branch (active or not) with how many users / reports use it – for the admin screen. */
export async function listBranchesAdmin() {
  return db
    .select({
      id: branches.id,
      code: branches.code,
      names: branches.names,
      isActive: branches.isActive,
      userCount: sql<number>`(select count(*)::int from users u where u.branch_id = ${branches.id})`,
      reportCount: sql<number>`(select count(*)::int from survey_reports r where r.branch_id = ${branches.id})`,
    })
    .from(branches)
    .orderBy(asc(branches.code));
}

export async function getBranch(id: number) {
  const [b] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  return b ?? null;
}
