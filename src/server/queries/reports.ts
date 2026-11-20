import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  sql,
} from "drizzle-orm";
import { db, isUsingMockDb } from "~db/index";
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
  const fromDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const toDate = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const monthLabel = targetDate.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  type AggregateRow = {
    branch_id: number;
    branch_code: string;
    branch_names: Record<string, string> | null;
    is_active: boolean;
    total_reports: number | string;
    draft_count: number | string;
    finalized_count: number | string;
    void_count: number | string;
  };

  async function getBranchStats(
    from: string,
    to: string,
  ): Promise<BranchReportStat[]> {
    const { rows } = await db.execute<AggregateRow>(sql`
      select
        b.id as branch_id,
        b.code as branch_code,
        b.names as branch_names,
        b.is_active,
        count(r.id)::int as total_reports,
        count(r.id) filter (where r.status = 'draft')::int as draft_count,
        count(r.id) filter (where r.status = 'finalized')::int as finalized_count,
        count(r.id) filter (where r.status = 'void')::int as void_count
      from branches b
      cross join (
        select ${from}::text as from_date, ${to}::text as to_date
      ) bounds
      left join survey_reports r
        on r.branch_id = b.id
        and (bounds.from_date = '' or r.report_date >= bounds.from_date::date)
        and (bounds.to_date = '' or r.report_date <= bounds.to_date::date)
      where b.is_active = true
        or r.id is not null
      group by b.id, b.code, b.names, b.is_active
      order by total_reports desc, b.code asc
    `);

    return rows.map((row) => ({
      branchId: row.branch_id,
      branchCode: row.branch_code,
      branchNames: row.branch_names ?? {},
      isActive: Boolean(row.is_active),
      totalReports: Number(row.total_reports),
      draftCount: Number(row.draft_count),
      finalizedCount: Number(row.finalized_count),
      voidCount: Number(row.void_count),
    }));
  }

  const [activeBranches, monthStats, allTimeStats] = await Promise.all([
    db.select({ id: branches.id }).from(branches).where(eq(branches.isActive, true)),
    getBranchStats(fromDate, toDate),
    getBranchStats("", ""),
  ]);

  function summarize(stats: BranchReportStat[]): PeriodBranchSummary {
    return {
      totalReports: stats.reduce((total, stat) => total + stat.totalReports, 0),
      finalizedCount: stats.reduce((total, stat) => total + stat.finalizedCount, 0),
      draftCount: stats.reduce((total, stat) => total + stat.draftCount, 0),
      voidCount: stats.reduce((total, stat) => total + stat.voidCount, 0),
      reportingBranches: stats.filter((stat) => stat.totalReports > 0).length,
      totalBranches: Math.max(activeBranches.length, stats.length),
      stats,
    };
  }

  const currentMonth = summarize(monthStats);
  const allTime = summarize(allTimeStats);

  return {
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
  truncated: boolean;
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
  const maxReports = 5000;
  const baseConds = [eq(surveyReports.status, "finalized")];
  if (filters.branchId) baseConds.push(eq(surveyReports.branchId, filters.branchId));
  if (filters.surveyorId) baseConds.push(eq(surveyReports.surveyorId, filters.surveyorId));
  if (filters.coverage) baseConds.push(eq(surveyReports.coverage, filters.coverage));
  if (filters.dateFrom) {
    baseConds.push(gte(surveyReports.reportDate, filters.dateFrom));
  }
  if (filters.dateTo) {
    baseConds.push(lte(surveyReports.reportDate, filters.dateTo));
  }
  if (filters.yearFrom) {
    baseConds.push(gte(surveyReports.manufactureYear, filters.yearFrom));
  }
  if (filters.yearTo) {
    baseConds.push(lte(surveyReports.manufactureYear, filters.yearTo));
  }
  if (filters.reportNo?.trim()) {
    baseConds.push(
      ilike(
        surveyReports.reportNo,
        `%${filters.reportNo.trim().replace(/[\\%_]/g, "\\$&")}%`,
      ),
    );
  }
  if (filters.plate?.trim()) {
    baseConds.push(
      ilike(
        surveyReports.plateNo,
        `%${filters.plate.trim().replace(/[\\%_]/g, "\\$&")}%`,
      ),
    );
  }
  if (filters.chassis?.trim()) {
    baseConds.push(
      ilike(
        surveyReports.chassisNo,
        `%${filters.chassis.trim().replace(/[\\%_]/g, "\\$&")}%`,
      ),
    );
  }
  if (filters.vehicleType?.trim()) {
    baseConds.push(
      ilike(
        surveyReports.vehicleType,
        `%${filters.vehicleType.trim().replace(/[\\%_]/g, "\\$&")}%`,
      ),
    );
  }
  if (filters.model?.trim()) {
    baseConds.push(
      ilike(
        surveyReports.model,
        `%${filters.model.trim().replace(/[\\%_]/g, "\\$&")}%`,
      ),
    );
  }
  if (filters.reportIds?.length) {
    baseConds.push(inArray(surveyReports.id, filters.reportIds));
  }
  if (!isUsingMockDb() && filters.hasSalvage === "yes") {
    baseConds.push(sql`exists (
      select 1 from report_items ri
      where ri.report_id = ${surveyReports.id}
        and ri.action = 'replace'
        and ri.is_recovery = true
    )`);
  } else if (!isUsingMockDb() && filters.hasSalvage === "no") {
    baseConds.push(sql`not exists (
      select 1 from report_items ri
      where ri.report_id = ${surveyReports.id}
        and ri.action = 'replace'
        and ri.is_recovery = true
    )`);
  }

  const sortBy = filters.sortBy ?? "date_desc";
  const orderBy =
    sortBy === "date_asc"
      ? [asc(surveyReports.reportDate), asc(surveyReports.reportNo)]
      : sortBy === "report_no_asc"
        ? [asc(surveyReports.reportNo)]
        : sortBy === "report_no_desc"
          ? [desc(surveyReports.reportNo)]
          : [desc(surveyReports.reportDate), desc(surveyReports.createdAt)];

  const allRawReports = await db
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
    .orderBy(...orderBy)
    .limit(isUsingMockDb() ? Number.MAX_SAFE_INTEGER : maxReports + 1);
  const truncated = allRawReports.length > maxReports;
  const rawReports = truncated
    ? allRawReports.slice(0, maxReports)
    : allRawReports;

  // Filter report-level fields consistently on both Postgres & in-memory mock DB
  const reportNoQ = filters.reportNo?.trim().toLowerCase() ?? "";
  const plateQ = filters.plate?.trim().toLowerCase() ?? "";
  const chassisQ = filters.chassis?.trim().toLowerCase() ?? "";
  const vehicleTypeQ = filters.vehicleType?.trim().toLowerCase() ?? "";
  const modelQ = filters.model?.trim().toLowerCase() ?? "";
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

  const reportIds = filteredReports.map((r) => r.report.id);
  const itemsByReport = new Map<string, ExportReportItem[]>();

  if (reportIds.length > 0) {
    // Query in chunks of 200 ids to stay well within SQL parameter limits
    for (let i = 0; i < reportIds.length; i += 200) {
      const chunk = reportIds.slice(i, i + 200);
      const itemRows = await db
        .select()
        .from(reportItems)
        .where(inArray(reportItems.reportId, chunk))
        .orderBy(asc(reportItems.action), asc(reportItems.position));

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

  let internalRows: InternalRow[] = filteredReports.map((entry) => {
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

  const rows: ExportReportRow[] = internalRows.map(({ _allItems: _unused, ...rest }) => rest);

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