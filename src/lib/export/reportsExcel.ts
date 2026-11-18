import * as XLSX from "xlsx";
import type { ExportFilters, ExportResult } from "@/server/queries/reports";

export interface ExcelExportMeta {
  locale: "en" | "am";
  exportedBy: string;
  exportedAt: string;
  filterLabels: Array<{ label: string; value: string }>;
}

function autoCols(rows: Array<Record<string, unknown>>): XLSX.ColInfo[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    for (const r of rows) {
      const val = r[key] == null ? "" : String(r[key]);
      if (val.length > maxLen) maxLen = val.length;
    }
    return { wch: Math.min(48, Math.max(10, maxLen + 3)) };
  });
}

export function buildFinalizedReportsWorkbook(
  data: ExportResult,
  filters: ExportFilters,
  meta: ExcelExportMeta,
): Uint8Array {
  const wb = XLSX.utils.book_new();
  const isAm = meta.locale === "am";

  // Sheet 1: Finalized Reports
  const reportRows = data.rows.map((r, idx) => ({
    "#": idx + 1,
    [isAm ? "የሪፖርት ቁጥር" : "Report No."]: r.reportNo,
    [isAm ? "ቀን" : "Report Date"]: r.reportDate,
    [isAm ? "ቅርንጫፍ ኮድ" : "Branch Code"]: r.branchCode,
    [isAm ? "ቅርንጫፍ" : "Branch Name"]: isAm ? r.branchNameAm : r.branchNameEn,
    [isAm ? "ሰርቬየር" : "Surveyor"]: r.surveyorName,
    [isAm ? "ሽፋን" : "Coverage"]:
      r.coverage === "comprehensive"
        ? isAm
          ? "ሙሉ ኢንሹራንስ"
          : "Comprehensive"
        : r.coverage === "third_party"
          ? isAm
            ? "ሦስተኛ ወገን"
            : "Third Party"
          : "—",
    [isAm ? "ሰሌዳ" : "Plate No."]: r.plateNo,
    [isAm ? "የተሽከርካሪ ዓይነት" : "Vehicle Type"]: r.vehicleType,
    [isAm ? "ሞዴል" : "Model"]: r.model,
    [isAm ? "ዓ.ም" : "Mfg Year"]: r.manufactureYear ?? "",
    [isAm ? "ሻሲ ቁጥር" : "Chassis No."]: r.chassisNo,
    [isAm ? "ሞተር ቁጥር" : "Engine No."]: r.engineNo ?? "",
    [isAm ? "ክሌም መለያ" : "Claim Ref"]: r.claimRef ?? "",
    [isAm ? "መተኪያ" : "Replace Qty"]: r.replaceCount,
    [isAm ? "ጥገና" : "Repair Qty"]: r.repairCount,
    [isAm ? "ሪከቨሪ (ቅሪት)" : "Salvage Qty"]: r.salvageCount,
    [isAm ? "ጠቅላላ እቃዎች" : "Total Parts"]: r.totalItemsCount,
    [isAm ? "የተጠናቀቀበት ጊዜ" : "Finalized At"]: r.finalizedAt
      ? r.finalizedAt.slice(0, 16).replace("T", " ")
      : "",
    [isAm ? "አስተያየት" : "Report Remarks"]: r.remarks ?? "",
  }));

  const reportsSheet =
    reportRows.length > 0
      ? XLSX.utils.json_to_sheet(reportRows)
      : XLSX.utils.aoa_to_sheet([
          [isAm ? "ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም" : "No finalized reports matched these filters."],
        ]);
  reportsSheet["!cols"] = autoCols(reportRows);
  XLSX.utils.book_append_sheet(wb, reportsSheet, "Finalized Reports");

  // Sheet 2: Itemized Parts Breakdown (when requested)
  if (filters.includeItems) {
    const itemRows: Array<Record<string, unknown>> = [];
    for (const r of data.rows) {
      for (const it of r.items) {
        itemRows.push({
          [isAm ? "የሪፖርት ቁጥር" : "Report No."]: r.reportNo,
          [isAm ? "ቀን" : "Report Date"]: r.reportDate,
          [isAm ? "ቅርንጫፍ" : "Branch"]: r.branchCode,
          [isAm ? "ሰሌዳ" : "Plate No."]: r.plateNo,
          [isAm ? "እርምጃ" : "Action"]:
            it.action === "replace"
              ? isAm
                ? "መተኪያ"
                : "Replace"
              : isAm
                ? "ጥገና"
                : "Repair",
          [isAm ? "ተ.ቁ" : "Line #"]: it.position,
          [isAm ? "የእቃ ስም (እንግሊዝኛ)" : "Part Name (EN)"]: it.nameEn,
          [isAm ? "የእቃ ስም (አማርኛ)" : "Part Name (AM)"]: it.nameAm,
          [isAm ? "ሁኔታ" : "Condition"]:
            it.condition === "new"
              ? isAm
                ? "አዲስ"
                : "New"
              : it.condition === "used"
                ? isAm
                  ? "ያገለገለ"
                  : "Used"
                : "",
          [isAm ? "ምንጭ" : "Origin"]:
            it.origin === "genuine"
              ? isAm
                ? "ኦሪጅናል"
                : "Genuine"
              : it.origin === "local"
                ? isAm
                  ? "ሎካል"
                  : "Local"
                : "",
          [isAm ? "ሪከቨሪ" : "Salvage"]: it.isRecovery ? "Yes" : "No",
          [isAm ? "ብዛት" : "Qty"]: it.quantity,
          [isAm ? "መግለጫ" : "Remark"]: it.remark ?? "",
        });
      }
    }

    const itemsSheet =
      itemRows.length > 0
        ? XLSX.utils.json_to_sheet(itemRows)
        : XLSX.utils.aoa_to_sheet([
            [isAm ? "ምንም እቃዎች አልተገኙም" : "No parts recorded for matched reports."],
          ]);
    itemsSheet["!cols"] = autoCols(itemRows);
    XLSX.utils.book_append_sheet(wb, itemsSheet, "Parts Breakdown");
  }

  // Sheet 3: Export Summary & Branch Totals
  const summaryAoa: Array<Array<string | number>> = [
    ["Awash Insurance — Finalized Survey Reports Export"],
    [isAm ? "የተላከበት ቀን" : "Generated At", meta.exportedAt],
    [isAm ? "የላከው ተጠቃሚ" : "Exported By", meta.exportedBy],
    [],
    [isAm ? "ማጠቃለያ መለኪያዎች" : "Summary Metrics", isAm ? "እሴት" : "Value"],
    [isAm ? "የተጠናቀቁ ሪፖርቶች" : "Finalized Reports", data.summary.totalReports],
    [isAm ? "ጠቅላላ መተኪያ እቃዎች" : "Total Replace Parts", data.summary.totalReplaceItems],
    [isAm ? "ጠቅላላ ጥገና እቃዎች" : "Total Repair Parts", data.summary.totalRepairItems],
    [isAm ? "ጠቅላላ ሪከቨሪ (ቅሪት)" : "Total Salvage Items", data.summary.totalSalvageItems],
    [isAm ? "ሙሉ ኢንሹራንስ" : "Comprehensive Reports", data.summary.comprehensiveCount],
    [isAm ? "ሦስተኛ ወገን" : "Third Party Reports", data.summary.thirdPartyCount],
    [isAm ? "ቅርንጫፎች" : "Branches Included", data.summary.uniqueBranches],
    [],
    [isAm ? "የተተገበሩ ማጣሪያዎች" : "Applied Filters", isAm ? "ዋጋ" : "Value"],
    ...(meta.filterLabels.length > 0
      ? meta.filterLabels.map((f) => [f.label, f.value])
      : [[isAm ? "ሁሉም የተጠናቀቁ ሪፖርቶች" : "All finalized reports", "—"]]),
  ];

  // Add per-branch aggregation
  const byBranch = new Map<
    string,
    { name: string; reports: number; replace: number; repair: number; salvage: number }
  >();
  for (const r of data.rows) {
    const cur = byBranch.get(r.branchCode) ?? {
      name: isAm ? r.branchNameAm : r.branchNameEn,
      reports: 0,
      replace: 0,
      repair: 0,
      salvage: 0,
    };
    cur.reports += 1;
    cur.replace += r.replaceCount;
    cur.repair += r.repairCount;
    cur.salvage += r.salvageCount;
    byBranch.set(r.branchCode, cur);
  }

  if (byBranch.size > 0) {
    summaryAoa.push(
      [],
      [
        isAm ? "ቅርንጫፍ ኮድ" : "Branch Code",
        isAm ? "ስም" : "Branch Name",
        isAm ? "ሪፖርቶች" : "Reports",
        isAm ? "መተኪያ" : "Replace",
        isAm ? "ጥገና" : "Repair",
        isAm ? "ሪከቨሪ" : "Salvage",
      ],
      ...Array.from(byBranch.entries()).map(([code, v]) => [
        code,
        v.name,
        v.reports,
        v.replace,
        v.repair,
        v.salvage,
      ]),
    );
  }

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryAoa);
  summarySheet["!cols"] = [
    { wch: 28 },
    { wch: 32 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, summarySheet, "Summary & Filters");

  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new Uint8Array(out);
}
