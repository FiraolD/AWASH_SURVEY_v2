import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "~db/index";
import { branches, surveyReports, users } from "~db/schema";

export async function listBranches() {
  return db.select().from(branches).where(eq(branches.isActive, true)).orderBy(asc(branches.code));
}

/** Every branch (active or not) with how many users / reports use it – for the admin screen. */
export async function listBranchesAdmin() {
  const [branchRows, userRows, reportRows] = await Promise.all([
    db.select().from(branches).orderBy(asc(branches.code)),
    db.select({ branchId: users.branchId }).from(users),
    db.select({ branchId: surveyReports.branchId }).from(surveyReports),
  ]);

  const userCounts = new Map<number, number>();
  for (const u of userRows) {
    if (u.branchId != null) {
      userCounts.set(u.branchId, (userCounts.get(u.branchId) ?? 0) + 1);
    }
  }

  const reportCounts = new Map<number, number>();
  for (const r of reportRows) {
    if (r.branchId != null) {
      reportCounts.set(r.branchId, (reportCounts.get(r.branchId) ?? 0) + 1);
    }
  }

  return branchRows.map((b) => ({
    id: b.id,
    code: b.code,
    names: b.names,
    isActive: b.isActive,
    userCount: userCounts.get(b.id) ?? 0,
    reportCount: reportCounts.get(b.id) ?? 0,
  }));
}

export async function getBranch(id: number) {
  const [b] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  return b ?? null;
}
