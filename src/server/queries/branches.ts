import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "~db/index";
import { branches } from "~db/schema";

const BRANCH_CACHE_TTL_MS = 60_000;
let activeBranchesCache: {
  rows: Array<typeof branches.$inferSelect>;
  expiresAt: number;
} | null = null;

export function invalidateBranchesCache() {
  activeBranchesCache = null;
}

export async function listBranches() {
  const now = Date.now();
  if (activeBranchesCache && activeBranchesCache.expiresAt > now) {
    return activeBranchesCache.rows;
  }
  const rows = await db
    .select()
    .from(branches)
    .where(eq(branches.isActive, true))
    .orderBy(asc(branches.code));
  activeBranchesCache = { rows, expiresAt: now + BRANCH_CACHE_TTL_MS };
  return rows;
}

/** Every branch (active or not) with how many users / reports use it – for the admin screen. */
export async function listBranchesAdmin() {
  const rows = await db.execute<{
    id: number;
    code: string;
    names: Record<string, string>;
    is_active: boolean;
    user_count: number;
    report_count: number;
  }>(sql`
    /* branches_admin_counts */
    SELECT
      b.id,
      b.code,
      b.names,
      b.is_active,
      coalesce(u.cnt, 0)::int AS user_count,
      coalesce(r.cnt, 0)::int AS report_count
    FROM branches b
    LEFT JOIN (
      SELECT branch_id, count(*)::int AS cnt
      FROM users
      WHERE branch_id IS NOT NULL
      GROUP BY branch_id
    ) u ON u.branch_id = b.id
    LEFT JOIN (
      SELECT branch_id, count(*)::int AS cnt
      FROM survey_reports
      WHERE branch_id IS NOT NULL
      GROUP BY branch_id
    ) r ON r.branch_id = b.id
    ORDER BY b.code ASC
  `);

  return rows.rows.map((b) => ({
    id: Number(b.id),
    code: b.code,
    names: b.names,
    isActive: Boolean(b.is_active),
    userCount: Number(b.user_count ?? 0),
    reportCount: Number(b.report_count ?? 0),
  }));
}

export async function getBranch(id: number) {
  const [b] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  return b ?? null;
}
