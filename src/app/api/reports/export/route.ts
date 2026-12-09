import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import {
  getSupervisorBranchRestriction,
  requireApiSession,
} from "@/server/permissions";
import { listBranches } from "@/server/queries/branches";
import { listUsers } from "@/server/queries/users";
import {
  listFinalizedReportsForExport,
  type ExportFilters,
  type ExportReportType,
} from "@/server/queries/reports";
import { buildFinalizedReportsWorkbook } from "@/lib/export/reportsExcel";
import { EXPORT_LIMITS, getExportMaxForFormat } from "@/lib/export/limits";
import { FinalizedReportsExportPdf } from "@/pdf/FinalizedReportsExportPdf";
import { checkRateLimit } from "@/server/rate-limit";
import { createExportJob } from "@/server/export/jobQueue";

function parseIntOpt(val: string | null | undefined): number | undefined {
  if (!val) return undefined;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

const VALID_EXPORT_TYPES = new Set<ExportReportType>([
  "reports_register",
  "salvage_detail",
  "executive_summary",
  "consolidated",
]);

const FILENAME_SLUGS: Record<ExportReportType, string> = {
  reports_register: "awash-reports-register",
  salvage_detail: "awash-salvage-report",
  executive_summary: "awash-executive-summary",
  consolidated: "awash-consolidated-reports",
};

function buildFiltersFromSearchParams(
  sp: URLSearchParams,
  userId: string,
  isSurveyor: boolean,
  format: string,
  forcedBranchId?: number,
): { exportType: ExportReportType; filters: ExportFilters } {
  const coverageRaw = sp.get("coverage");
  const hasSalvageRaw = sp.get("hasSalvage");
  const sortByRaw = sp.get("sortBy");
  const exportTypeRaw = sp.get("exportType") as ExportReportType | null;
  const exportType: ExportReportType =
    exportTypeRaw && VALID_EXPORT_TYPES.has(exportTypeRaw)
      ? exportTypeRaw
      : "reports_register";

  const rawIds = sp.get("reportIds");
  const reportIds = rawIds
    ? rawIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const includeItems =
    sp.get("includeItems") === "1" || sp.get("includeItems") === "true";

  const filters: ExportFilters = {
    dateFrom: sp.get("dateFrom") || undefined,
    dateTo: sp.get("dateTo") || undefined,
    branchId: forcedBranchId ?? parseIntOpt(sp.get("branchId")),
    surveyorId: isSurveyor ? userId : sp.get("surveyorId") || undefined,
    coverage:
      coverageRaw === "comprehensive" || coverageRaw === "third_party"
        ? coverageRaw
        : undefined,
    reportNo: sp.get("reportNo") || undefined,
    plate: sp.get("plate") || undefined,
    chassis: sp.get("chassis") || undefined,
    vehicleType: sp.get("vehicleType") || undefined,
    model: sp.get("model") || undefined,
    yearFrom: parseIntOpt(sp.get("yearFrom")),
    yearTo: parseIntOpt(sp.get("yearTo")),
    hasSalvage:
      hasSalvageRaw === "yes" || hasSalvageRaw === "no"
        ? hasSalvageRaw
        : "all",
    sortBy:
      sortByRaw === "date_asc" ||
      sortByRaw === "report_no_asc" ||
      sortByRaw === "report_no_desc"
        ? sortByRaw
        : "date_desc",
    includeItems: format === "preview" ? false : includeItems,
    exportType,
    reportIds: reportIds && reportIds.length > 0 ? reportIds : undefined,
  };

  return { exportType, filters };
}

async function prepareExportPayload(
  sessionUser: { id: string; role: string; name?: string | null; email?: string | null },
  filters: ExportFilters,
  exportType: ExportReportType,
  locale: "en" | "am",
) {
  const isAm = locale === "am";
  const tr = (am: string, en: string) => (isAm ? am : en);
  const isSurveyor = sessionUser.role === "surveyor";

  const [data, allBranches, allUsers] = await Promise.all([
    listFinalizedReportsForExport(filters),
    listBranches(),
    !isSurveyor ? listUsers() : Promise.resolve([]),
  ]);

  const filterLabels: Array<{ label: string; value: string }> = [];
  if (filters.reportIds && filters.reportIds.length > 0) {
    filterLabels.push({
      label: tr("የተመረጡ ሪፖርቶች", "Selected Reports"),
      value: `${filters.reportIds.length} ${tr("ሪፖርቶች", "selected")}`,
    });
  }
  if (filters.dateFrom || filters.dateTo) {
    filterLabels.push({
      label: tr("ቀን", "Date Range"),
      value: `${filters.dateFrom ?? "…"} → ${filters.dateTo ?? "…"}`,
    });
  }
  if (filters.branchId) {
    const b = allBranches.find((x) => x.id === filters.branchId);
    const bNames = (b?.names ?? {}) as Record<string, string>;
    filterLabels.push({
      label: tr("ቅርንጫፍ", "Branch"),
      value: b
        ? `${b.code} (${isAm ? bNames.am || bNames.en : bNames.en || bNames.am})`
        : String(filters.branchId),
    });
  }
  if (filters.coverage) {
    filterLabels.push({
      label: tr("ሽፋን", "Coverage"),
      value:
        filters.coverage === "comprehensive"
          ? tr("ሙሉ ኢንሹራንስ", "Comprehensive")
          : tr("ሦስተኛ ወገን", "Third Party"),
    });
  }
  if (filters.surveyorId) {
    const u = allUsers.find((x) => x.id === filters.surveyorId);
    filterLabels.push({
      label: tr("ሰርቬየር", "Surveyor"),
      value: u?.fullName ?? (sessionUser.name || sessionUser.email || filters.surveyorId),
    });
  }
  if (filters.reportNo) {
    filterLabels.push({ label: tr("የሪፖርት ቁጥር", "Report No."), value: filters.reportNo });
  }
  if (filters.plate) {
    filterLabels.push({ label: tr("ሰሌዳ", "Plate"), value: filters.plate });
  }
  if (filters.chassis) {
    filterLabels.push({ label: tr("ሻሲ", "Chassis"), value: filters.chassis });
  }
  if (filters.vehicleType) {
    filterLabels.push({
      label: tr("የተሽከርካሪ ዓይነት", "Vehicle Type"),
      value: filters.vehicleType,
    });
  }
  if (filters.model) {
    filterLabels.push({ label: tr("ሞዴል", "Model"), value: filters.model });
  }
  if (filters.yearFrom || filters.yearTo) {
    filterLabels.push({
      label: tr("የምርት ዓመት", "Mfg Year"),
      value: `${filters.yearFrom ?? "…"} - ${filters.yearTo ?? "…"}`,
    });
  }
  if (filters.hasSalvage && filters.hasSalvage !== "all") {
    filterLabels.push({
      label: tr("ሪከቨሪ", "Salvage"),
      value:
        filters.hasSalvage === "yes"
          ? tr("ሪከቨሪ ያላቸው ብቻ", "With salvage only")
          : tr("ሪከቨሪ የሌላቸው", "Without salvage"),
    });
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const exportedAt = now.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const exportedDate = `${String(now.getUTCDate()).padStart(2, "0")}/${String(
    now.getUTCMonth() + 1,
  ).padStart(2, "0")}/${now.getUTCFullYear()}`;
  const exportedTime = now.toLocaleTimeString("en-US", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  const exportedBy = sessionUser.name || sessionUser.email || "User";
  const fileBase = FILENAME_SLUGS[exportType] ?? "awash-finalized-reports";

  return {
    data,
    today,
    fileBase,
    meta: {
      locale,
      exportedBy,
      exportedAt,
      exportedDate,
      exportedTime,
      filterLabels,
    },
  };
}

export async function GET(req: NextRequest) {
  const guard = await requireApiSession();
  if (guard.response) return guard.response;
  const user = guard.user;

  const sp = req.nextUrl.searchParams;
  const format = (sp.get("format") ?? "preview").toLowerCase();
  const locale: "en" | "am" = sp.get("locale") === "am" ? "am" : "en";
  const isSurveyor = user.role === "surveyor";
  const forcedBranchId = getSupervisorBranchRestriction(user);

  if (format === "preview") {
    const rl = await checkRateLimit({
      key: `export-preview:${user.id}`,
      max: EXPORT_LIMITS.RATE_LIMIT_PREVIEW_MAX,
      windowMs: EXPORT_LIMITS.RATE_LIMIT_PREVIEW_WINDOW_MS,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many filter refreshes. Please pause a moment.", retryAfterSeconds: rl.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const { filters } = buildFiltersFromSearchParams(
      sp,
      user.id,
      isSurveyor,
      format,
      forcedBranchId,
    );
    const data = await listFinalizedReportsForExport(filters);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (format !== "xlsx" && format !== "excel" && format !== "pdf") {
    return NextResponse.json(
      { error: "Unsupported format. Use preview, xlsx, or pdf." },
      { status: 400 },
    );
  }

  const rl = await checkRateLimit({
    key: `export-download:${user.id}`,
    max: EXPORT_LIMITS.RATE_LIMIT_EXPORT_MAX,
    windowMs: EXPORT_LIMITS.RATE_LIMIT_EXPORT_WINDOW_MS,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Export rate limit reached (${EXPORT_LIMITS.RATE_LIMIT_EXPORT_MAX} exports per 5 minutes). Wait ${rl.retryAfterSeconds}s and try again.`,
        code: "RATE_LIMIT_EXCEEDED",
        retryAfterSeconds: rl.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const { exportType, filters } = buildFiltersFromSearchParams(
    sp,
    user.id,
    isSurveyor,
    format,
    forcedBranchId,
  );
  const prepared = await prepareExportPayload(
    user,
    filters,
    exportType,
    locale,
  );

  const normalizedFmt = format === "pdf" ? "pdf" : "xlsx";
  const maxAllowed = getExportMaxForFormat(normalizedFmt);
  if (prepared.data.rows.length > maxAllowed) {
    return NextResponse.json(
      {
        error: `Selection contains ${prepared.data.rows.length} reports, which exceeds the ${normalizedFmt.toUpperCase()} export limit of ${maxAllowed} reports. Narrow your date/branch filters or select a smaller subset.`,
        code: "EXPORT_LIMIT_EXCEEDED",
        count: prepared.data.rows.length,
        max: maxAllowed,
      },
      { status: 422 },
    );
  }

  if (normalizedFmt === "xlsx") {
    const bytes = buildFinalizedReportsWorkbook(
      prepared.data,
      filters,
      prepared.meta,
    );
    const body = new Uint8Array(bytes);
    return new Response(body, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${prepared.fileBase}-${prepared.today}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const buffer = await renderToBuffer(
    FinalizedReportsExportPdf({
      data: prepared.data,
      filters,
      locale: prepared.meta.locale,
      exportedBy: prepared.meta.exportedBy,
      exportedAt: prepared.meta.exportedAt,
      exportedDate: prepared.meta.exportedDate,
      exportedTime: prepared.meta.exportedTime,
      filterLabels: prepared.meta.filterLabels,
    }),
  );
  const body = new Uint8Array(buffer);
  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${prepared.fileBase}-${prepared.today}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(req: NextRequest) {
  const guard = await requireApiSession();
  if (guard.response) return guard.response;
  const user = guard.user;

  const rl = await checkRateLimit({
    key: `export-download:${user.id}`,
    max: EXPORT_LIMITS.RATE_LIMIT_EXPORT_MAX,
    windowMs: EXPORT_LIMITS.RATE_LIMIT_EXPORT_WINDOW_MS,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Export rate limit reached. Wait ${rl.retryAfterSeconds}s and try again.`,
        code: "RATE_LIMIT_EXCEEDED",
        retryAfterSeconds: rl.retryAfterSeconds,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const sp = req.nextUrl.searchParams;
  const formatRaw = (sp.get("format") ?? "xlsx").toLowerCase();
  if (formatRaw !== "xlsx" && formatRaw !== "excel" && formatRaw !== "pdf") {
    return NextResponse.json(
      { error: "Unsupported format. Use xlsx or pdf." },
      { status: 400 },
    );
  }
  const normalizedFmt: "xlsx" | "pdf" = formatRaw === "pdf" ? "pdf" : "xlsx";
  const locale: "en" | "am" = sp.get("locale") === "am" ? "am" : "en";
  const isSurveyor = user.role === "surveyor";
  const forcedBranchId = getSupervisorBranchRestriction(user);

  const { exportType, filters } = buildFiltersFromSearchParams(
    sp,
    user.id,
    isSurveyor,
    normalizedFmt,
    forcedBranchId,
  );
  const prepared = await prepareExportPayload(
    user,
    filters,
    exportType,
    locale,
  );

  const maxAllowed = getExportMaxForFormat(normalizedFmt);
  if (prepared.data.rows.length > maxAllowed) {
    return NextResponse.json(
      {
        error: `Selection contains ${prepared.data.rows.length} reports, which exceeds the ${normalizedFmt.toUpperCase()} export limit of ${maxAllowed} reports. Narrow your filters or select fewer rows.`,
        code: "EXPORT_LIMIT_EXCEEDED",
        count: prepared.data.rows.length,
        max: maxAllowed,
      },
      { status: 422 },
    );
  }

  const filename = `${prepared.fileBase}-${prepared.today}.${normalizedFmt}`;
  const job = await createExportJob({
    userId: user.id,
    format: normalizedFmt,
    filename,
    data: prepared.data,
    filters,
    meta: prepared.meta,
  });

  return NextResponse.json(
    {
      jobId: job.id,
      status: job.status,
      format: job.format,
      totalReports: job.totalReports,
      filename: job.filename,
    },
    { status: 202, headers: { "Cache-Control": "no-store" } },
  );
}
