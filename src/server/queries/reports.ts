import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "~db/index";
import {
  branches,
  reportItems,
  reportPhotos,
  reportRevisions,
  surveyReports,
  users,
} from "~db/schema";

const DASHBOARD_CACHE_TTL_MS = 15_000;

type DashboardCacheStore = {
  monthlyStats: Map<string, { value: DashboardBranchStatsData; expiresAt: number }>;
  slaStats: Map<string, { value: SurveySlaStats; expiresAt: number }>;
};

const gDash = globalThis as unknown as { __awashDashboardCache?: DashboardCacheStore };
function getDashboardCache(): DashboardCacheStore {
  if (!gDash.__awashDashboardCache) {
    gDash.__awashDashboardCache = {
      monthlyStats: new Map(),
      slaStats: new Map(),
    };
  }
  return gDash.__awashDashboardCache;
}

export function invalidateDashboardStatsCache() {
  const c = getDashboardCache();
  c.monthlyStats.clear();
  c.slaStats.clear();
}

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

  const [rows, countResult] = await Promise.all([
    db.execute<{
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
    `),
    db.execute<{ count: number }>(sql`
      select count(*)::int as count
      from survey_reports r
      ${where}
    `),
  ]);

  const count = Number(countResult.rows[0]?.count ?? 0);

  return { rows: rows.rows, total: count, page, pageSize };
}

export type ReportRevisionEntry = {
  id: string;
  revisionNo: number;
  reportNo: string | null;
  reason: string | null;
  reopenedBy: string | null;
  reopenedByName: string | null;
  reopenedAt: string;
  itemCounts: { replace: number; repair: number; salvage: number } | null;
};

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

  const [items, revisions, photos] = await Promise.all([
    db
      .select()
      .from(reportItems)
      .where(eq(reportItems.reportId, id))
      .orderBy(reportItems.action, reportItems.position),
    db
      .select({
        revision: reportRevisions,
        reopenedByName: users.fullName,
      })
      .from(reportRevisions)
      .leftJoin(users, eq(reportRevisions.reopenedBy, users.id))
      .where(eq(reportRevisions.reportId, id))
      .orderBy(desc(reportRevisions.revisionNo))
      .then((revRows): ReportRevisionEntry[] =>
        revRows.map(({ revision, reopenedByName }) => {
          const snap = (revision.snapshot ?? {}) as Record<string, any>;
          const counts = snap.itemCounts as
            | { replace?: number; repair?: number; salvage?: number }
            | undefined;
          return {
            id: revision.id,
            revisionNo: Number(revision.revisionNo ?? 0),
            reportNo: revision.reportNo ?? null,
            reason: revision.reason ?? null,
            reopenedBy: revision.reopenedBy ?? null,
            reopenedByName: reopenedByName ?? null,
            reopenedAt:
              revision.reopenedAt instanceof Date
                ? revision.reopenedAt.toISOString()
                : String(revision.reopenedAt ?? ""),
            itemCounts: counts
              ? {
                  replace: Number(counts.replace ?? 0),
                  repair: Number(counts.repair ?? 0),
                  salvage: Number(counts.salvage ?? 0),
                }
              : null,
          };
        }),
      )
      .catch((): ReportRevisionEntry[] => []),
    db
      .select({
        id: reportPhotos.id,
        category: reportPhotos.category,
        caption: reportPhotos.caption,
        mimeType: reportPhotos.mimeType,
        fileName: reportPhotos.fileName,
        sizeBytes: reportPhotos.sizeBytes,
        createdAt: reportPhotos.createdAt,
      })
      .from(reportPhotos)
      .where(eq(reportPhotos.reportId, id))
      .orderBy(asc(reportPhotos.createdAt))
      .then((photoRows) =>
        photoRows.map((p) => ({
          id: p.id,
          category: p.category,
          caption: p.caption ?? null,
          mimeType: p.mimeType,
          fileName: p.fileName,
          sizeBytes: Number(p.sizeBytes ?? 0),
          createdAt:
            p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt ?? ""),
        })),
      )
      .catch(() => []),
  ]);

  return {
    report: result.report,
    branchName:
      typeof result.branchName === "object" && result.branchName
        ? (result.branchName as any).en || (result.branchName as any).am
        : null,
    items,
    revisions,
    photos,
  };
}

export type DuplicateVehicleMatch = {
  id: string;
  reportNo: string | null;
  status: string;
  reportDate: string;
  plateNo: string | null;
  chassisNo: string | null;
  claimRef: string | null;
  branchCode: string;
};

export async function findDuplicateVehicleReports(opts: {
  excludeReportId?: string;
  plateNo?: string | null;
  chassisNo?: string | null;
  claimRef?: string | null;
}): Promise<DuplicateVehicleMatch[]> {
  const plate = (opts.plateNo ?? "").trim().toUpperCase();
  const chassis = (opts.chassisNo ?? "").trim().toUpperCase();
  const claim = (opts.claimRef ?? "").trim().toUpperCase();

  if (!plate && !chassis && !claim) return [];

  const excludeId = opts.excludeReportId ?? "";
  try {
    const rows = await db.execute<{
      id: string;
      report_no: string | null;
      status: string;
      report_date: string;
      plate_no: string | null;
      chassis_no: string | null;
      claim_ref: string | null;
      branch_code: string;
    }>(sql`
      /* duplicate_vehicle_check */
      WITH input AS (
        SELECT
          ${excludeId}::text AS exclude_id,
          ${plate}::text AS plate,
          ${chassis}::text AS chassis,
          ${claim}::text AS claim
      )
      SELECT
        r.id,
        r.report_no,
        r.status,
        r.report_date::text AS report_date,
        r.plate_no,
        r.chassis_no,
        r.claim_ref,
        coalesce(b.code, 'HQ') AS branch_code
      FROM survey_reports r
      JOIN branches b ON b.id = r.branch_id
      CROSS JOIN input i
      WHERE r.status <> 'void'
        AND r.created_at >= now() - interval '90 days'
        AND (i.exclude_id = '' OR r.id::text <> i.exclude_id)
        AND (
          (i.plate <> '' AND upper(btrim(coalesce(r.plate_no, ''))) = i.plate)
          OR (i.chassis <> '' AND upper(btrim(coalesce(r.chassis_no, ''))) = i.chassis)
          OR (i.claim <> '' AND upper(btrim(coalesce(r.claim_ref, ''))) = i.claim)
        )
      ORDER BY r.created_at DESC
      LIMIT 5
    `);

    return rows.rows.map((r) => ({
      id: r.id,
      reportNo: r.report_no ?? null,
      status: r.status,
      reportDate: r.report_date,
      plateNo: r.plate_no ?? null,
      chassisNo: r.chassis_no ?? null,
      claimRef: r.claim_ref ?? null,
      branchCode: r.branch_code,
    }));
  } catch {
    return [];
  }
}

export type SurveySlaStats = {
  totalReports: number;
  finalizedCount: number;
  avgTurnaroundHours: number;
  reopenedCount: number;
  reopenRatePct: number;
  topParts: Array<{ nameEn: string; nameAm: string; count: number }>;
};

export async function getSurveySlaStats(branchId?: number): Promise<SurveySlaStats> {
  const cache = getDashboardCache().slaStats;
  const cacheKey = branchId != null ? String(branchId) : "all";
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  try {
    const rows = await db.execute<{
      total_reports: number;
      finalized_count: number;
      avg_turnaround_hours: number;
      reopened_count: number;
      reopen_rate_pct: number;
      top_parts: Array<{ nameEn: string; nameAm: string; count: number }> | null;
    }>(sql`
      /* survey_sla_stats */
      WITH scoped AS (
        SELECT id, status, created_at, finalized_at, revision_no
        FROM survey_reports
        WHERE (${branchId ?? null}::int IS NULL OR branch_id = ${branchId ?? null}::int)
      ),
      agg AS (
        SELECT
          count(*)::int AS total_reports,
          count(*) FILTER (WHERE status = 'finalized' AND finalized_at IS NOT NULL)::int AS finalized_count,
          coalesce(round(avg(GREATEST(0, EXTRACT(EPOCH FROM (finalized_at - created_at)) / 3600.0)) FILTER (WHERE status = 'finalized' AND finalized_at IS NOT NULL)::numeric, 1), 0)::float8 AS avg_turnaround_hours,
          count(*) FILTER (WHERE status = 'finalized' AND coalesce(revision_no, 0) > 0)::int AS reopened_count
        FROM scoped
      ),
      top_parts AS (
        SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) AS items
        FROM (
          SELECT
            coalesce(nullif(btrim(ri.names->>'en'), ''), nullif(btrim(ri.names->>'am'), '')) AS "nameEn",
            coalesce(nullif(btrim(ri.names->>'am'), ''), nullif(btrim(ri.names->>'en'), '')) AS "nameAm",
            sum(coalesce(ri.quantity, 1))::int AS count
          FROM report_items ri
          JOIN scoped s ON s.id = ri.report_id
          WHERE ri.action = 'replace'
            AND (coalesce(btrim(ri.names->>'en'), '') <> '' OR coalesce(btrim(ri.names->>'am'), '') <> '')
          GROUP BY 1, 2
          ORDER BY count DESC
          LIMIT 5
        ) t
      )
      SELECT
        a.total_reports,
        a.finalized_count,
        a.avg_turnaround_hours,
        a.reopened_count,
        CASE WHEN a.finalized_count > 0
          THEN round((a.reopened_count::numeric / a.finalized_count::numeric) * 100, 1)::float8
          ELSE 0
        END AS reopen_rate_pct,
        tp.items AS top_parts
      FROM agg a, top_parts tp
    `);
    const r = rows.rows[0];
    const value: SurveySlaStats = !r
      ? {
          totalReports: 0,
          finalizedCount: 0,
          avgTurnaroundHours: 0,
          reopenedCount: 0,
          reopenRatePct: 0,
          topParts: [],
        }
      : {
          totalReports: Number(r.total_reports ?? 0),
          finalizedCount: Number(r.finalized_count ?? 0),
          avgTurnaroundHours: Number(r.avg_turnaround_hours ?? 0),
          reopenedCount: Number(r.reopened_count ?? 0),
          reopenRatePct: Number(r.reopen_rate_pct ?? 0),
          topParts: Array.isArray(r.top_parts) ? r.top_parts : [],
        };

    cache.set(cacheKey, { value, expiresAt: now + DASHBOARD_CACHE_TTL_MS });
    return value;
  } catch {
    return {
      totalReports: 0,
      finalizedCount: 0,
      avgTurnaroundHours: 0,
      reopenedCount: 0,
      reopenRatePct: 0,
      topParts: [],
    };
  }
}

export type BranchReportStat = {
  branchId: number;
  branchCode: string;
  branchNames: Record<string, string>;
  isActive: boolean;
  totalReports: number;
  draftCount: number;
  finalizedCount: number;
  voidCount: number;
};

export type PeriodBranchSummary = {
  totalReports: number;
  finalizedCount: number;
  draftCount: number;
  voidCount: number;
  reportingBranches: number;
  totalBranches: number;
  stats: BranchReportStat[];
};

export type DashboardBranchStatsData = {
  year: number;
  month: number;
  monthLabel: string;
  fromDate: string;
  toDate: string;
  totalMonthReports: number;
  stats: BranchReportStat[];
  currentMonth: PeriodBranchSummary;
  allTime: PeriodBranchSummary;
};

export async function getMonthlyBranchReportStats(
  targetDate: Date = new Date(),
): Promise<DashboardBranchStatsData> {
  const year = targetDate.getFullYear();
  const month = targetDate.getMonth() + 1; // 1-12
  const cacheKey = `${year}-${String(month).padStart(2, "0")}`;
  const cache = getDashboardCache().monthlyStats;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const fromDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const toDate = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const monthLabel = targetDate.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  const [allBranches, aggRes] = await Promise.all([
    db
      .select({
        id: branches.id,
        code: branches.code,
        names: branches.names,
        isActive: branches.isActive,
      })
      .from(branches)
      .orderBy(asc(branches.code)),
    db.execute<{
      branch_id: number;
      status: string;
      all_count: number;
      month_count: number;
    }>(sql`
      /* monthly_branch_report_stats */
      SELECT
        branch_id,
        status::text AS status,
        count(*)::int AS all_count,
        count(*) FILTER (
          WHERE report_date >= ${fromDate}::date
            AND report_date <= ${toDate}::date
        )::int AS month_count
      FROM survey_reports
      GROUP BY branch_id, status
    `),
  ]);

  const activeBranchCount = allBranches.filter((b) => Boolean(b.isActive)).length;
  const allCounts = new Map<
    number,
    { total: number; draft: number; finalized: number; void: number }
  >();
  const monthCounts = new Map<
    number,
    { total: number; draft: number; finalized: number; void: number }
  >();

  let allTotal = 0;
  let allFinalized = 0;
  let allDraft = 0;
  let allVoid = 0;

  let monthTotal = 0;
  let monthFinalized = 0;
  let monthDraft = 0;
  let monthVoid = 0;

  for (const row of aggRes.rows) {
    const branchId = Number(row.branch_id);
    const status = String(row.status);
    const aCount = Number(row.all_count ?? 0);
    const mCount = Number(row.month_count ?? 0);

    if (aCount > 0) {
      const aEntry = allCounts.get(branchId) ?? {
        total: 0,
        draft: 0,
        finalized: 0,
        void: 0,
      };
      aEntry.total += aCount;
      allTotal += aCount;
      if (status === "finalized") {
        aEntry.finalized += aCount;
        allFinalized += aCount;
      } else if (status === "draft") {
        aEntry.draft += aCount;
        allDraft += aCount;
      } else if (status === "void") {
        aEntry.void += aCount;
        allVoid += aCount;
      }
      allCounts.set(branchId, aEntry);
    }

    if (mCount > 0) {
      const mEntry = monthCounts.get(branchId) ?? {
        total: 0,
        draft: 0,
        finalized: 0,
        void: 0,
      };
      mEntry.total += mCount;
      monthTotal += mCount;
      if (status === "finalized") {
        mEntry.finalized += mCount;
        monthFinalized += mCount;
      } else if (status === "draft") {
        mEntry.draft += mCount;
        monthDraft += mCount;
      } else if (status === "void") {
        mEntry.void += mCount;
        monthVoid += mCount;
      }
      monthCounts.set(branchId, mEntry);
    }
  }

  function buildSummaryFromCounts(
    counts: Map<number, { total: number; draft: number; finalized: number; void: number }>,
    totalReports: number,
    finalizedCount: number,
    draftCount: number,
    voidCount: number,
  ): PeriodBranchSummary {
    const stats: BranchReportStat[] = allBranches
      .filter((b) => Boolean(b.isActive) || (counts.get(b.id)?.total ?? 0) > 0)
      .map((b) => {
        const c = counts.get(b.id) ?? {
          total: 0,
          draft: 0,
          finalized: 0,
          void: 0,
        };
        return {
          branchId: b.id,
          branchCode: b.code,
          branchNames: (b.names ?? {}) as Record<string, string>,
          isActive: Boolean(b.isActive),
          totalReports: c.total,
          draftCount: c.draft,
          finalizedCount: c.finalized,
          voidCount: c.void,
        };
      })
      .sort(
        (a, b) =>
          b.totalReports - a.totalReports ||
          a.branchCode.localeCompare(b.branchCode),
      );

    let reportingBranches = 0;
    for (const s of stats) {
      if (s.totalReports > 0) reportingBranches += 1;
    }

    return {
      totalReports,
      finalizedCount,
      draftCount,
      voidCount,
      reportingBranches,
      totalBranches: Math.max(activeBranchCount, stats.length),
      stats,
    };
  }

  const currentMonth = buildSummaryFromCounts(
    monthCounts,
    monthTotal,
    monthFinalized,
    monthDraft,
    monthVoid,
  );
  const allTime = buildSummaryFromCounts(
    allCounts,
    allTotal,
    allFinalized,
    allDraft,
    allVoid,
  );

  const result: DashboardBranchStatsData = {
    year,
    month,
    monthLabel,
    fromDate,
    toDate,
    totalMonthReports: currentMonth.totalReports,
    stats: currentMonth.stats,
    currentMonth,
    allTime,
  };

  cache.set(cacheKey, { value: result, expiresAt: now + DASHBOARD_CACHE_TTL_MS });
  return result;
}

export type ExportReportType =
  | "reports_register"
  | "salvage_detail"
  | "executive_summary"
  | "consolidated";

export type ExportFilters = {
  dateFrom?: string;
  dateTo?: string;
  branchId?: number;
  surveyorId?: string;
  coverage?: "comprehensive" | "third_party";
  reportNo?: string;
  plate?: string;
  chassis?: string;
  vehicleType?: string;
  model?: string;
  yearFrom?: number;
  yearTo?: number;
  hasSalvage?: "all" | "yes" | "no";
  sortBy?: "date_desc" | "date_asc" | "report_no_asc" | "report_no_desc";
  includeItems?: boolean;
  exportType?: ExportReportType;
  reportIds?: string[];
};

export type ExportReportItem = {
  id: string;
  action: "replace" | "repair";
  position: number;
  nameEn: string;
  nameAm: string;
  condition: "new" | "used" | null;
  origin: "genuine" | "local" | null;
  isRecovery: boolean;
  quantity: number;
  remark: string | null;
};

export type ExportSalvageItem = {
  id: string;
  reportId: string;
  reportNo: string;
  reportDate: string;
  finalizedAt: string | null;
  claimRef: string | null;
  coverage: "comprehensive" | "third_party" | null;
  branchCode: string;
  branchNameEn: string;
  branchNameAm: string;
  surveyorId: string;
  surveyorName: string;
  surveyorPhone: string | null;
  plateNo: string;
  chassisNo: string;
  engineNo: string | null;
  vehicleType: string;
  model: string;
  manufactureYear: number | null;
  position: number;
  partNameEn: string;
  partNameAm: string;
  condition: "new" | "used" | null;
  origin: "genuine" | "local" | null;
  quantity: number;
  remark: string | null;
};

export type ExportReportRow = {
  id: string;
  reportNo: string;
  reportDate: string;
  finalizedAt: string | null;
  claimRef: string | null;
  coverage: "comprehensive" | "third_party" | null;
  branchId: number;
  branchCode: string;
  branchNameEn: string;
  branchNameAm: string;
  surveyorId: string;
  surveyorName: string;
  surveyorPhone: string | null;
  plateNo: string;
  chassisNo: string;
  engineNo: string | null;
  vehicleType: string;
  model: string;
  manufactureYear: number | null;
  printLang: string;
  remarks: string | null;
  replaceCount: number;
  repairCount: number;
  salvageCount: number;
  totalItemsCount: number;
  items: ExportReportItem[];
};

export type ExportGroupStat = {
  key: string;
  labelEn: string;
  labelAm: string;
  reports: number;
  replaceItems: number;
  repairItems: number;
  salvageItems: number;
};

export type ExportSummary = {
  totalReports: number;
  totalReplaceItems: number;
  totalRepairItems: number;
  totalSalvageItems: number;
  newPartsCount: number;
  usedPartsCount: number;
  genuinePartsCount: number;
  localPartsCount: number;
  reportsWithSalvage: number;
  comprehensiveCount: number;
  thirdPartyCount: number;
  uniqueBranches: number;
  uniqueSurveyors: number;
  branchBreakdown: ExportGroupStat[];
  surveyorBreakdown: ExportGroupStat[];
};

export type ExportResult = {
  rows: ExportReportRow[];
  salvageItems: ExportSalvageItem[];
  summary: ExportSummary;
  truncated?: boolean;
};

function toDateStr(v: unknown): string {
  if (!v) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function toIsoOrNull(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  return s || null;
}

export async function listFinalizedReportsForExport(
  filters: ExportFilters,
): Promise<ExportResult> {
  const dateFrom = filters.dateFrom?.trim() ?? "";
  const dateTo = filters.dateTo?.trim() ?? "";
  const yearFrom =
    typeof filters.yearFrom === "number" && !Number.isNaN(filters.yearFrom)
      ? filters.yearFrom
      : null;
  const yearTo =
    typeof filters.yearTo === "number" && !Number.isNaN(filters.yearTo)
      ? filters.yearTo
      : null;

  const baseConds = [eq(surveyReports.status, "finalized")];
  if (filters.branchId) baseConds.push(eq(surveyReports.branchId, filters.branchId));
  if (filters.surveyorId) baseConds.push(eq(surveyReports.surveyorId, filters.surveyorId));
  if (filters.coverage) baseConds.push(eq(surveyReports.coverage, filters.coverage));
  if (dateFrom) baseConds.push(gte(surveyReports.reportDate, dateFrom));
  if (dateTo) baseConds.push(lte(surveyReports.reportDate, dateTo));
  if (yearFrom !== null) baseConds.push(gte(surveyReports.manufactureYear, yearFrom));
  if (yearTo !== null) baseConds.push(lte(surveyReports.manufactureYear, yearTo));
  if (filters.reportIds && filters.reportIds.length > 0 && filters.reportIds.length <= 500) {
    baseConds.push(inArray(surveyReports.id, filters.reportIds));
  }

  const rawReports = await db
    .select({
      report: surveyReports,
      branchCode: branches.code,
      branchNames: branches.names,
      surveyorName: users.fullName,
      surveyorPhone: users.phone,
    })
    .from(surveyReports)
    .leftJoin(branches, eq(surveyReports.branchId, branches.id))
    .leftJoin(users, eq(surveyReports.surveyorId, users.id))
    .where(and(...baseConds))
    .orderBy(desc(surveyReports.reportDate), desc(surveyReports.createdAt));

  // Filter report-level fields consistently on both Postgres & in-memory mock DB
  const reportNoQ = filters.reportNo?.trim().toLowerCase() ?? "";
  const plateQ = filters.plate?.trim().toLowerCase() ?? "";
  const chassisQ = filters.chassis?.trim().toLowerCase() ?? "";
  const vehicleTypeQ = filters.vehicleType?.trim().toLowerCase() ?? "";
  const modelQ = filters.model?.trim().toLowerCase() ?? "";
  const selectedIdSet =
    filters.reportIds && filters.reportIds.length > 0
      ? new Set(filters.reportIds)
      : null;

  const filteredReports = rawReports.filter((row) => {
    const r = row.report;
    if (r.status !== "finalized") return false;
    if (selectedIdSet && !selectedIdSet.has(r.id)) return false;
    if (filters.branchId && r.branchId !== filters.branchId) return false;
    if (filters.surveyorId && r.surveyorId !== filters.surveyorId) return false;
    if (filters.coverage && r.coverage !== filters.coverage) return false;

    const rDate = toDateStr(r.reportDate);
    if (dateFrom && rDate < dateFrom) return false;
    if (dateTo && rDate > dateTo) return false;

    if (reportNoQ && !(r.reportNo ?? "").toLowerCase().includes(reportNoQ)) {
      return false;
    }
    if (plateQ && !(r.plateNo ?? "").toLowerCase().includes(plateQ)) {
      return false;
    }
    if (chassisQ && !(r.chassisNo ?? "").toLowerCase().includes(chassisQ)) {
      return false;
    }
    if (
      vehicleTypeQ &&
      !(r.vehicleType ?? "").toLowerCase().includes(vehicleTypeQ)
    ) {
      return false;
    }
    if (modelQ && !(r.model ?? "").toLowerCase().includes(modelQ)) {
      return false;
    }
    if (yearFrom !== null) {
      if (r.manufactureYear == null || r.manufactureYear < yearFrom) return false;
    }
    if (yearTo !== null) {
      if (r.manufactureYear == null || r.manufactureYear > yearTo) return false;
    }
    return true;
  });

  const PREVIEW_CAP = 5000;
  const truncated = filteredReports.length > PREVIEW_CAP;
  const boundedReports = truncated
    ? filteredReports.slice(0, PREVIEW_CAP)
    : filteredReports;

  const reportIds = boundedReports.map((r) => r.report.id);
  const itemsByReport = new Map<string, ExportReportItem[]>();

  if (reportIds.length > 0) {
    // Query in parallel chunks of 200 ids to stay well within SQL parameter limits
    const chunks: string[][] = [];
    for (let i = 0; i < reportIds.length; i += 200) {
      chunks.push(reportIds.slice(i, i + 200));
    }
    const chunkResults = await Promise.all(
      chunks.map((chunk) =>
        db
          .select()
          .from(reportItems)
          .where(inArray(reportItems.reportId, chunk))
          .orderBy(asc(reportItems.action), asc(reportItems.position)),
      ),
    );

    for (const itemRows of chunkResults) {
      for (const it of itemRows) {
        const list = itemsByReport.get(it.reportId) ?? [];
        const names = (it.names ?? {}) as Record<string, string>;
        list.push({
          id: it.id,
          action: it.action,
          position: it.position,
          nameEn: names.en ?? "",
          nameAm: names.am ?? "",
          condition: (it.condition ?? null) as "new" | "used" | null,
          origin: (it.origin ?? null) as "genuine" | "local" | null,
          isRecovery: Boolean(it.isRecovery),
          quantity: Number(it.quantity ?? 1),
          remark: it.remark ?? null,
        });
        itemsByReport.set(it.reportId, list);
      }
    }
  }

  const shouldEmbedItems = Boolean(filters.includeItems);

  type InternalRow = ExportReportRow & { _allItems: ExportReportItem[] };

  let internalRows: InternalRow[] = boundedReports.map((entry) => {
    const r = entry.report;
    const rawItems = itemsByReport.get(r.id) ?? [];
    rawItems.sort((a, b) => {
      if (a.action !== b.action) return a.action === "replace" ? -1 : 1;
      return a.position - b.position;
    });

    const replaceCount = rawItems.filter((it) => it.action === "replace").length;
    const repairCount = rawItems.filter((it) => it.action === "repair").length;
    const salvageCount = rawItems.filter(
      (it) => it.action === "replace" && it.isRecovery,
    ).length;

    const bNames = (entry.branchNames ?? {}) as Record<string, string>;

    return {
      id: r.id,
      reportNo: r.reportNo ?? "—",
      reportDate: toDateStr(r.reportDate),
      finalizedAt: toIsoOrNull(r.finalizedAt),
      claimRef: r.claimRef ?? null,
      coverage: (r.coverage ?? null) as "comprehensive" | "third_party" | null,
      branchId: r.branchId,
      branchCode: entry.branchCode ?? "",
      branchNameEn: bNames.en || entry.branchCode || "",
      branchNameAm: bNames.am || bNames.en || entry.branchCode || "",
      surveyorId: r.surveyorId,
      surveyorName: entry.surveyorName ?? "",
      surveyorPhone: entry.surveyorPhone ?? null,
      plateNo: r.plateNo ?? "",
      chassisNo: r.chassisNo ?? "",
      engineNo: r.engineNo ?? null,
      vehicleType: r.vehicleType ?? "",
      model: r.model ?? "",
      manufactureYear: r.manufactureYear ?? null,
      printLang: r.printLang ?? "am",
      remarks: r.remarks ?? null,
      replaceCount,
      repairCount,
      salvageCount,
      totalItemsCount: rawItems.length,
      items: shouldEmbedItems ? rawItems : [],
      _allItems: rawItems,
    };
  });

  if (filters.hasSalvage === "yes") {
    internalRows = internalRows.filter((r) => r.salvageCount > 0);
  } else if (filters.hasSalvage === "no") {
    internalRows = internalRows.filter((r) => r.salvageCount === 0);
  }

  const sortBy = filters.sortBy ?? "date_desc";
  internalRows.sort((a, b) => {
    if (sortBy === "date_asc") {
      return a.reportDate.localeCompare(b.reportDate) || a.reportNo.localeCompare(b.reportNo);
    }
    if (sortBy === "report_no_asc") {
      return a.reportNo.localeCompare(b.reportNo);
    }
    if (sortBy === "report_no_desc") {
      return b.reportNo.localeCompare(a.reportNo);
    }
    return b.reportDate.localeCompare(a.reportDate) || b.reportNo.localeCompare(a.reportNo);
  });

  const salvageItems: ExportSalvageItem[] = [];
  const branchMap = new Map<string, ExportGroupStat>();
  const surveyorMap = new Map<string, ExportGroupStat>();

  let totalReplaceItems = 0;
  let totalRepairItems = 0;
  let totalSalvageItems = 0;
  let newPartsCount = 0;
  let usedPartsCount = 0;
  let genuinePartsCount = 0;
  let localPartsCount = 0;
  let reportsWithSalvage = 0;
  let comprehensiveCount = 0;
  let thirdPartyCount = 0;

  for (const r of internalRows) {
    totalReplaceItems += r.replaceCount;
    totalRepairItems += r.repairCount;
    totalSalvageItems += r.salvageCount;
    if (r.salvageCount > 0) reportsWithSalvage += 1;
    if (r.coverage === "comprehensive") comprehensiveCount += 1;
    if (r.coverage === "third_party") thirdPartyCount += 1;

    const bKey = r.branchCode || String(r.branchId);
    const bStat = branchMap.get(bKey) ?? {
      key: bKey,
      labelEn: `${r.branchCode} — ${r.branchNameEn}`,
      labelAm: `${r.branchCode} — ${r.branchNameAm}`,
      reports: 0,
      replaceItems: 0,
      repairItems: 0,
      salvageItems: 0,
    };
    bStat.reports += 1;
    bStat.replaceItems += r.replaceCount;
    bStat.repairItems += r.repairCount;
    bStat.salvageItems += r.salvageCount;
    branchMap.set(bKey, bStat);

    const sKey = r.surveyorId || r.surveyorName || "unknown";
    const sStat = surveyorMap.get(sKey) ?? {
      key: sKey,
      labelEn: r.surveyorName || "—",
      labelAm: r.surveyorName || "—",
      reports: 0,
      replaceItems: 0,
      repairItems: 0,
      salvageItems: 0,
    };
    sStat.reports += 1;
    sStat.replaceItems += r.replaceCount;
    sStat.repairItems += r.repairCount;
    sStat.salvageItems += r.salvageCount;
    surveyorMap.set(sKey, sStat);

    for (const it of r._allItems) {
      if (it.action === "replace") {
        if (it.condition === "new") newPartsCount += 1;
        if (it.condition === "used") usedPartsCount += 1;
        if (it.origin === "genuine") genuinePartsCount += 1;
        if (it.origin === "local") localPartsCount += 1;

        if (it.isRecovery) {
          salvageItems.push({
            id: it.id,
            reportId: r.id,
            reportNo: r.reportNo,
            reportDate: r.reportDate,
            finalizedAt: r.finalizedAt,
            claimRef: r.claimRef,
            coverage: r.coverage,
            branchCode: r.branchCode,
            branchNameEn: r.branchNameEn,
            branchNameAm: r.branchNameAm,
            surveyorId: r.surveyorId,
            surveyorName: r.surveyorName,
            surveyorPhone: r.surveyorPhone,
            plateNo: r.plateNo,
            chassisNo: r.chassisNo,
            engineNo: r.engineNo,
            vehicleType: r.vehicleType,
            model: r.model,
            manufactureYear: r.manufactureYear,
            position: it.position,
            partNameEn: it.nameEn,
            partNameAm: it.nameAm,
            condition: it.condition,
            origin: it.origin,
            quantity: it.quantity,
            remark: it.remark,
          });
        }
      }
    }
  }

  const branchBreakdown = Array.from(branchMap.values()).sort(
    (a, b) => b.reports - a.reports || a.key.localeCompare(b.key),
  );
  const surveyorBreakdown = Array.from(surveyorMap.values()).sort(
    (a, b) => b.reports - a.reports || a.labelEn.localeCompare(b.labelEn),
  );

  const rows: ExportReportRow[] = internalRows.map((row) => {
    const clean = { ...row } as Partial<typeof row>;
    delete clean._allItems;
    return clean as ExportReportRow;
  });

  return {
    rows,
    salvageItems,
    truncated,
    summary: {
      totalReports: rows.length,
      totalReplaceItems,
      totalRepairItems,
      totalSalvageItems,
      newPartsCount,
      usedPartsCount,
      genuinePartsCount,
      localPartsCount,
      reportsWithSalvage,
      comprehensiveCount,
      thirdPartyCount,
      uniqueBranches: branchBreakdown.length,
      uniqueSurveyors: surveyorBreakdown.length,
      branchBreakdown,
      surveyorBreakdown,
    },
  };
}