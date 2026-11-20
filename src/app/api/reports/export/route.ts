import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getActiveSession } from "@/server/permissions";
import { listBranches } from "@/server/queries/branches";
import { listUsers } from "@/server/queries/users";
import {
  listFinalizedReportsForExport,
  type ExportFilters,
  type ExportReportType,
} from "@/server/queries/reports";
import { buildFinalizedReportsWorkbook } from "@/lib/export/reportsExcel";
import { FinalizedReportsExportPdf } from "@/pdf/FinalizedReportsExportPdf";

function parseIntOpt(val: string | null): number | undefined {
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

export async function GET(req: NextRequest) {
  const user = await getActiveSession();
  if (!user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const format = (sp.get("format") ?? "preview").toLowerCase();
  const locale = sp.get("locale") === "am" ? "am" : "en";
  const isAm = locale === "am";
  const tr = (am: string, en: string) => (isAm ? am : en);

  const isSurveyor = user.role === "surveyor";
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
  if (reportIds && reportIds.length > 5000) {
    return NextResponse.json(
      { error: "Select no more than 5,000 reports per export." },
      { status: 413 },
    );
  }

  const includeItems =
    sp.get("includeItems") === "1" || sp.get("includeItems") === "true";

  const filters: ExportFilters = {
    dateFrom: sp.get("dateFrom") || undefined,
    dateTo: sp.get("dateTo") || undefined,
    branchId: parseIntOpt(sp.get("branchId")),
    surveyorId: isSurveyor
      ? user.id
      : sp.get("surveyorId") || undefined,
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

  const data = await listFinalizedReportsForExport(filters);

  if (data.truncated && format !== "preview") {
    return NextResponse.json(
      { error: "Narrow the filters to export 5,000 reports or fewer." },
      { status: 413 },
    );
  }

  if (format === "preview") {
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const [allBranches, allUsers] = await Promise.all([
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
      value: u?.fullName ?? (user.name || user.email || filters.surveyorId),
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
  const exportedBy = user.name || user.email || "User";
  const fileBase = FILENAME_SLUGS[exportType] ?? "awash-finalized-reports";

  if (format === "xlsx" || format === "excel") {
    const bytes = buildFinalizedReportsWorkbook(data, filters, {
      locale,
      exportedBy,
      exportedAt,
      exportedDate,
      exportedTime,
      filterLabels,
    });
    const body = new Uint8Array(bytes);
    return new Response(body, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileBase}-${today}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "pdf") {
    const buffer = await renderToBuffer(
      FinalizedReportsExportPdf({
        data,
        filters,
        locale,
        exportedBy,
        exportedAt,
        exportedDate,
        exportedTime,
        filterLabels,
      }),
    );
    const body = new Uint8Array(buffer);
    return new Response(body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileBase}-${today}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(
    { error: "Unsupported format. Use preview, xlsx, or pdf." },
    { status: 400 },
  );
}
