import "server-only";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { db } from "~db/index";
import { branches, reportItems, surveyReports, users } from "~db/schema";

export async function listReportsPaged(opts: {
  plate?: string;
  chassis?: string;
  status?: "draft" | "finalized" | "void";
  branchId?: number;
  dateFrom?: string;
  dateTo?: string;
  surveyorId?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, opts.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conds: ReturnType<typeof sql>[] = [];
  if (opts.plate)
    conds.push(sql`upper(r.plate_no) like ${"%" + opts.plate.toUpperCase() + "%"}`);
  if (opts.chassis)
    conds.push(sql`upper(r.chassis_no) like ${"%" + opts.chassis.toUpperCase() + "%"}`);
  if (opts.status) conds.push(sql`r.status = ${opts.status}`);
  if (opts.branchId) conds.push(sql`r.branch_id = ${opts.branchId}`);
  if (opts.surveyorId) conds.push(sql`r.surveyor_id = ${opts.surveyorId}::uuid`);
  if (opts.dateFrom) conds.push(sql`r.report_date >= ${opts.dateFrom}`);
  if (opts.dateTo) conds.push(sql`r.report_date <= ${opts.dateTo}`);

  const where = conds.length ? sql`where ${sql.join(conds, sql` and `)}` : sql``;

  const rows = await db.execute<{
    id: string;
    report_no: string | null;
    report_date: string;
    plate_no: string | null;
    chassis_no: string | null;
    status: "draft" | "finalized" | "void";
    coverage: "comprehensive" | "third_party" | null;
    branch_code: string;
    surveyor_name: string | null;
  }>(sql`
    select 
      r.id, r.report_no, r.report_date, r.plate_no, r.chassis_no, r.status, r.coverage,
      b.code as branch_code,
      u.full_name as surveyor_name
    from survey_reports r
    join branches b on b.id = r.branch_id
    left join users u on u.id = r.surveyor_id
    ${where}
    order by r.created_at desc
    limit ${pageSize} offset ${offset}
  `);

  const [{ count }] = (
    await db.execute<{ count: number }>(sql`
      select count(*)::int as count
      from survey_reports r
      ${where}
    `)
  ).rows;

  return { rows: rows.rows, total: count, page, pageSize };
}

export async function getReport(id: string) {
  const [result] = await db
    .select({
      report: surveyReports,
      branchName: branches.names, 
    })
    .from(surveyReports)
    .leftJoin(branches, eq(surveyReports.branchId, branches.id))
    .where(eq(surveyReports.id, id))
    .limit(1);

  if (!result) return null;

  const items = await db
    .select()
    .from(reportItems)
    .where(eq(reportItems.reportId, id))
    .orderBy(reportItems.action, reportItems.position);

  return { 
    report: result.report, 
    branchName: typeof result.branchName === 'object' && result.branchName 
      ? (result.branchName as any).en || (result.branchName as any).am 
      : null, 
    items 
  };
}

export type BranchReportStat = {
  branchId: number;
  branchCode: string;
  branchNames: Record<string, string>;
  totalReports: number;
  draftCount: number;
  finalizedCount: number;
  voidCount: number;
};

export async function getMonthlyBranchReportStats(
  targetDate: Date = new Date(),
): Promise<{
  year: number;
  month: number;
  monthLabel: string;
  totalMonthReports: number;
  stats: BranchReportStat[];
}> {
  const year = targetDate.getFullYear();
  const month = targetDate.getMonth() + 1; // 1-12
  const fromDate = `${year}-${String(month).padStart(2, "0")}-01`;

  // Last day of month
  const lastDay = new Date(year, month, 0).getDate();
  const toDate = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const monthLabel = targetDate.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  const rows = await db.execute<{
    branch_id: number;
    branch_code: string;
    branch_names: Record<string, string>;
    total_reports: number;
    draft_count: number;
    finalized_count: number;
    void_count: number;
  }>(sql`
    select
      b.id as branch_id,
      b.code as branch_code,
      b.names as branch_names,
      count(r.id)::int as total_reports,
      count(case when r.status = 'draft' then 1 end)::int as draft_count,
      count(case when r.status = 'finalized' then 1 end)::int as finalized_count,
      count(case when r.status = 'void' then 1 end)::int as void_count
    from branches b
    left join survey_reports r on r.branch_id = b.id
      and r.report_date >= ${fromDate}
      and r.report_date <= ${toDate}
    where b.is_active = true
    group by b.id, b.code, b.names
    order by total_reports desc, b.code asc
  `);

  const stats: BranchReportStat[] = rows.rows.map((r) => ({
    branchId: r.branch_id,
    branchCode: r.branch_code,
    branchNames: r.branch_names ?? {},
    totalReports: Number(r.total_reports ?? 0),
    draftCount: Number(r.draft_count ?? 0),
    finalizedCount: Number(r.finalized_count ?? 0),
    voidCount: Number(r.void_count ?? 0),
  }));

  const totalMonthReports = stats.reduce((sum, s) => sum + s.totalReports, 0);

  return {
    year,
    month,
    monthLabel,
    totalMonthReports,
    stats,
  };
}