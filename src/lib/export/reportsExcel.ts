import * as XLSX from "xlsx";
import type { ExportFilters, ExportResult } from "@/server/queries/reports";

export interface ExcelExportMeta {
  locale: "en" | "am";
  exportedBy: string;
  exportedAt: string;
  exportedDate: string;
  exportedTime: string;
  filterLabels: Array<{ label: string; value: string }>;
}

function autoColsFromAoa(
  aoa: Array<Array<string | number>>,
  headerRowIdx: number,
): XLSX.ColInfo[] {
  const header = aoa[headerRowIdx] ?? [];
  const colCount = Math.max(header.length, ...aoa.slice(headerRowIdx).map((r) => r.length));
  const widths: XLSX.ColInfo[] = [];

  for (let c = 0; c < colCount; c++) {
    let maxLen = String(header[c] ?? "").length;
    for (let r = headerRowIdx; r < aoa.length; r++) {
      const val = aoa[r]?.[c];
      const len = val == null ? 0 : String(val).length;
      if (len > maxLen) maxLen = len;
    }
    widths.push({ wch: Math.min(44, Math.max(10, maxLen + 3)) });
  }
  return widths;
}

function buildCorporateHeaderRows(
  title: string,
  subtitle: string,
  kpiLine: string,
  colCount: number,
  meta: ExcelExportMeta,
): { rows: Array<Array<string | number>>; merges: XLSX.Range[] } {
  const isAm = meta.locale === "am";
  const rightCol = Math.max(4, colCount - 2);
  const valCol = Math.max(5, colCount - 1);
  const midEnd = Math.max(2, rightCol - 1);

  const makeBlank = (): Array<string | number> => Array(colCount).fill("");

  const r0 = makeBlank();
  r0[0] = "Awash Insurance S.C.";
  r0[2] = isAm
    ? "አዋሽ ኢንሹራንስ አ.ማ. — Awash Insurance S.C."
    : "Awash Insurance S.C.";
  r0[rightCol] = isAm ? "ተጠቃሚ:" : "User:";
  r0[valCol] = meta.exportedBy;

  const r1 = makeBlank();
  r1[2] = title;
  r1[rightCol] = isAm ? "ቀን:" : "Date:";
  r1[valCol] = meta.exportedDate;

  const filterSummary =
    meta.filterLabels.length > 0
      ? meta.filterLabels.map((f) => `${f.label}: ${f.value}`).join("  |  ")
      : isAm
        ? "ሁሉም የተጠናቀቁ ሪፖርቶች"
        : "All finalized reports";

  const r2 = makeBlank();
  r2[0] = subtitle;
  r2[2] = `${isAm ? "ማጣሪያዎች" : "Filters"}: ${filterSummary}`;
  r2[rightCol] = isAm ? "ሰዓት:" : "Time:";
  r2[valCol] = meta.exportedTime;

  const r3 = makeBlank();
  r3[0] = kpiLine;

  const r4 = makeBlank();

  const merges: XLSX.Range[] = [];
  if (midEnd >= 2) {
    merges.push(
      { s: { r: 0, c: 2 }, e: { r: 0, c: midEnd } },
      { s: { r: 1, c: 2 }, e: { r: 1, c: midEnd } },
      { s: { r: 2, c: 2 }, e: { r: 2, c: midEnd } },
    );
  }
  merges.push({ s: { r: 3, c: 0 }, e: { r: 3, c: colCount - 1 } });

  return { rows: [r0, r1, r2, r3, r4], merges };
}

function coverageLabel(
  cov: "comprehensive" | "third_party" | null,
  isAm: boolean,
): string {
  if (cov === "comprehensive") return isAm ? "ሙሉ ኢንሹራንስ" : "Comprehensive";
  if (cov === "third_party") return isAm ? "ሦስተኛ ወገን" : "Third Party";
  return "—";
}

function conditionLabel(cond: "new" | "used" | null, isAm: boolean): string {
  if (cond === "new") return isAm ? "አዲስ" : "New";
  if (cond === "used") return isAm ? "ያገለገለ" : "Used";
  return "";
}

function originLabel(orig: "genuine" | "local" | null, isAm: boolean): string {
  if (orig === "genuine") return isAm ? "ኦሪጅናል" : "Genuine";
  if (orig === "local") return isAm ? "ሎካል" : "Local";
  return "";
}

export function buildFinalizedReportsWorkbook(
  data: ExportResult,
  filters: ExportFilters,
  meta: ExcelExportMeta,
): Uint8Array {
  const wb = XLSX.utils.book_new();
  const isAm = meta.locale === "am";
  const exportType = filters.exportType ?? "reports_register";

  const includeReportsSheet =
    exportType === "reports_register" || exportType === "consolidated";
  const includeSalvageSheet =
    exportType === "salvage_detail" || exportType === "consolidated";
  const includePartsSheet =
    exportType === "parts_breakdown" || exportType === "consolidated";
  const includeSummarySheet =
    exportType === "executive_summary" || exportType === "consolidated";

  const kpiLine = isAm
    ? `ጠቅላላ: ${data.summary.totalReports} ሪፖርቶች  |  መተኪያ: ${data.summary.totalReplaceItems} (አዲስ ${data.summary.newPartsCount}, ያገለገለ ${data.summary.usedPartsCount})  |  ጥገና: ${data.summary.totalRepairItems}  |  ቅሪት (Salvage): ${data.summary.totalSalvageItems}  |  ቅርንጫፎች: ${data.summary.uniqueBranches}`
    : `Summary: ${data.summary.totalReports} Finalized Reports  |  Replace: ${data.summary.totalReplaceItems} (New ${data.summary.newPartsCount}, Used ${data.summary.usedPartsCount})  |  Repair: ${data.summary.totalRepairItems}  |  Salvage Returns: ${data.summary.totalSalvageItems}  |  Branches: ${data.summary.uniqueBranches}`;

  // =========================================================================
  // Finalized Reports Sheet
  // =========================================================================
  if (includeReportsSheet) {
    const reportHeaders = [
      "#",
      isAm ? "የሪፖርት ቁጥር" : "Report No.",
      isAm ? "ክሌም መለያ" : "Claim Ref",
      isAm ? "የሪፖርት ቀን" : "Report Date",
      isAm ? "የተጠናቀቀበት ጊዜ" : "Finalized At",
      isAm ? "ቅርንጫፍ ኮድ" : "Branch Code",
      isAm ? "ቅርንጫፍ ስም" : "Branch Name",
      isAm ? "ሰርቬየር" : "Surveyor Name",
      isAm ? "ስልክ" : "Surveyor Phone",
      isAm ? "ሽፋን" : "Coverage",
      isAm ? "ሰሌዳ" : "Plate No.",
      isAm ? "የተሽከርካሪ ዓይነት" : "Vehicle Type",
      isAm ? "ሞዴል" : "Model",
      isAm ? "ዓ.ም" : "Mfg Year",
      isAm ? "ሻሲ ቁጥር" : "Chassis No.",
      isAm ? "ሞተር ቁጥር" : "Engine No.",
      isAm ? "መተኪያ" : "Replace Qty",
      isAm ? "ጥገና" : "Repair Qty",
      isAm ? "ሪከቨሪ (ቅሪት)" : "Salvage Qty",
      isAm ? "ጠቅላላ እቃዎች" : "Total Parts",
      isAm ? "አስተያየት" : "Report Remarks",
    ];

    const sheet1Header = buildCorporateHeaderRows(
      isAm
        ? "የተጠናቀቁ የተሽከርካሪ ጉዳት ዳሰሳ ሪፖርቶች"
        : "Finalized Motor Damage Survey Reports",
      isAm ? "የተጠናቀቁ ሪፖርቶች ዝርዝር" : "Finalized Reports Register",
      kpiLine,
      reportHeaders.length,
      meta,
    );

    const reportDataRows: Array<Array<string | number>> = data.rows.map((r, idx) => [
      idx + 1,
      r.reportNo,
      r.claimRef ?? "",
      r.reportDate,
      r.finalizedAt ? r.finalizedAt.slice(0, 16).replace("T", " ") : "",
      r.branchCode,
      isAm ? r.branchNameAm : r.branchNameEn,
      r.surveyorName,
      r.surveyorPhone ?? "",
      coverageLabel(r.coverage, isAm),
      r.plateNo,
      r.vehicleType,
      r.model,
      r.manufactureYear ?? "",
      r.chassisNo,
      r.engineNo ?? "",
      r.replaceCount,
      r.repairCount,
      r.salvageCount,
      r.totalItemsCount,
      r.remarks ?? "",
    ]);

    if (reportDataRows.length > 0) {
      const totalsRow: Array<string | number> = Array(reportHeaders.length).fill("");
      totalsRow[1] = isAm ? "ጠቅላላ ድምር" : "TOTAL";
      totalsRow[16] = data.summary.totalReplaceItems;
      totalsRow[17] = data.summary.totalRepairItems;
      totalsRow[18] = data.summary.totalSalvageItems;
      totalsRow[19] = data.summary.totalReplaceItems + data.summary.totalRepairItems;
      reportDataRows.push(totalsRow);
    } else {
      reportDataRows.push([
        isAm ? "በተመረጡት ማጣሪያዎች ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም" : "No finalized reports matched these filters.",
      ]);
    }

    const sheet1Aoa = [...sheet1Header.rows, reportHeaders, ...reportDataRows];
    const reportsSheet = XLSX.utils.aoa_to_sheet(sheet1Aoa);
    reportsSheet["!merges"] = sheet1Header.merges;
    reportsSheet["!cols"] = autoColsFromAoa(sheet1Aoa, sheet1Header.rows.length);
    XLSX.utils.book_append_sheet(wb, reportsSheet, "Finalized Reports");
  }

  // =========================================================================
  // Detailed Salvage / Recovery Items Report Sheet
  // =========================================================================
  if (includeSalvageSheet) {
    const salvageHeaders = [
      "#",
      isAm ? "የእቃ ስም (እንግሊዝኛ)" : "Part Name (EN)",
      isAm ? "የእቃ ስም (አማርኛ)" : "Part Name (AM)",
      isAm ? "በሪፖርት ተ.ቁ" : "Report Pos #",
      isAm ? "ሁኔታ" : "Condition",
      isAm ? "ምንጭ" : "Origin",
      isAm ? "ብዛት" : "Qty",
      isAm ? "የእቃ መግለጫ" : "Part Remark",
      isAm ? "የሪፖርት ቁጥር" : "Report No.",
      isAm ? "የሪፖርት ቀን" : "Report Date",
      isAm ? "የተጠናቀቀበት ጊዜ" : "Finalized At",
      isAm ? "ክሌም መለያ" : "Claim Ref",
      isAm ? "ሽፋን" : "Coverage",
      isAm ? "ቅርንጫፍ ኮድ" : "Branch Code",
      isAm ? "ቅርንጫፍ ስም" : "Branch Name",
      isAm ? "ሰርቬየር ስም" : "Surveyor Name",
      isAm ? "የሰርቬየር ስልክ" : "Surveyor Phone",
      isAm ? "ሰሌዳ" : "Plate No.",
      isAm ? "የተሽከርካሪ ዓይነት" : "Vehicle Type",
      isAm ? "ሞዴል" : "Model",
      isAm ? "ዓ.ም" : "Mfg Year",
      isAm ? "ሻሲ ቁጥር" : "Chassis No.",
      isAm ? "ሞተር ቁጥር" : "Engine No.",
    ];

    const salvageKpi = isAm
      ? `ጠቅላላ ቅሪት (Salvage) እቃዎች: ${data.salvageItems.length}  |  ሪከቨሪ ያላቸው ሪፖርቶች: ${data.summary.reportsWithSalvage} / ${data.summary.totalReports}`
      : `Total Salvage Items: ${data.salvageItems.length}  |  Reports with Salvage: ${data.summary.reportsWithSalvage} / ${data.summary.totalReports}`;

    const sheet2Header = buildCorporateHeaderRows(
      isAm
        ? "ለኩባንያ የሚመለሱ የቅሪት (Salvage) እቃዎች ዝርዝር ሪፖርት"
        : "Detailed Salvage / Company-Recovery Parts Report",
      isAm ? "የቅሪት እቃዎች መቆጣጠሪያ" : "Salvage Recovery Register",
      salvageKpi,
      salvageHeaders.length,
      meta,
    );

    const salvageDataRows: Array<Array<string | number>> = data.salvageItems.map((s, idx) => [
      idx + 1,
      s.partNameEn,
      s.partNameAm,
      s.position,
      conditionLabel(s.condition, isAm),
      originLabel(s.origin, isAm),
      s.quantity,
      s.remark ?? "",
      s.reportNo,
      s.reportDate,
      s.finalizedAt ? s.finalizedAt.slice(0, 16).replace("T", " ") : "",
      s.claimRef ?? "",
      coverageLabel(s.coverage, isAm),
      s.branchCode,
      isAm ? s.branchNameAm : s.branchNameEn,
      s.surveyorName,
      s.surveyorPhone ?? "",
      s.plateNo,
      s.vehicleType,
      s.model,
      s.manufactureYear ?? "",
      s.chassisNo,
      s.engineNo ?? "",
    ]);

    if (salvageDataRows.length > 0) {
      const totalQty = data.salvageItems.reduce((sum, s) => sum + (s.quantity || 1), 0);
      const totalRow: Array<string | number> = Array(salvageHeaders.length).fill("");
      totalRow[1] = isAm ? "ጠቅላላ ቅሪት ብዛት" : "TOTAL SALVAGE QTY";
      totalRow[6] = totalQty;
      salvageDataRows.push(totalRow);
    } else {
      salvageDataRows.push([
        isAm
          ? "በተመረጡት ሪፖርቶች ውስጥ ለኩባንያ የሚመለስ ቅሪት እቃ አልተመዘገበም።"
          : "No salvage/recovery items recorded for the matched finalized reports.",
      ]);
    }

    const sheet2Aoa = [...sheet2Header.rows, salvageHeaders, ...salvageDataRows];
    const salvageSheet = XLSX.utils.aoa_to_sheet(sheet2Aoa);
    salvageSheet["!merges"] = sheet2Header.merges;
    salvageSheet["!cols"] = autoColsFromAoa(sheet2Aoa, sheet2Header.rows.length);
    XLSX.utils.book_append_sheet(wb, salvageSheet, "Salvage Items");
  }

  // =========================================================================
  // Itemized Parts Breakdown Sheet
  // =========================================================================
  if (includePartsSheet) {
    const itemHeaders = [
      "#",
      isAm ? "የሪፖርት ቁጥር" : "Report No.",
      isAm ? "ክሌም መለያ" : "Claim Ref",
      isAm ? "ቀን" : "Report Date",
      isAm ? "ቅርንጫፍ" : "Branch",
      isAm ? "ሰርቬየር" : "Surveyor",
      isAm ? "ሰሌዳ" : "Plate No.",
      isAm ? "ተሽከርካሪ" : "Vehicle",
      isAm ? "እርምጃ" : "Action",
      isAm ? "ተ.ቁ" : "Pos #",
      isAm ? "የእቃ ስም (እንግሊዝኛ)" : "Part Name (EN)",
      isAm ? "የእቃ ስም (አማርኛ)" : "Part Name (AM)",
      isAm ? "ሁኔታ" : "Condition",
      isAm ? "ምንጭ" : "Origin",
      isAm ? "ሪከቨሪ" : "Salvage",
      isAm ? "ብዛት" : "Qty",
      isAm ? "መግለጫ" : "Remark",
    ];

    const sheet3Header = buildCorporateHeaderRows(
      isAm ? "የተለወጡ እና የተጠገኑ እቃዎች ዝርዝር" : "All Finalized Parts Breakdown (Replace & Repair)",
      isAm ? "ዝርዝር እቃዎች" : "Itemized Parts Register",
      kpiLine,
      itemHeaders.length,
      meta,
    );

    const itemRows: Array<Array<string | number>> = [];
    let lineSeq = 1;
    let totalItemQty = 0;
    for (const r of data.rows) {
      const veh = [r.vehicleType, r.model, r.manufactureYear].filter(Boolean).join(" ");
      for (const it of r.items) {
        totalItemQty += it.quantity || 1;
        itemRows.push([
          lineSeq++,
          r.reportNo,
          r.claimRef ?? "",
          r.reportDate,
          r.branchCode,
          r.surveyorName,
          r.plateNo,
          veh,
          it.action === "replace" ? (isAm ? "መተኪያ" : "Replace") : isAm ? "ጥገና" : "Repair",
          it.position,
          it.nameEn,
          it.nameAm,
          conditionLabel(it.condition, isAm),
          originLabel(it.origin, isAm),
          it.isRecovery ? (isAm ? "አዎ (ቅሪት)" : "Yes (Salvage)") : isAm ? "አይ" : "No",
          it.quantity,
          it.remark ?? "",
        ]);
      }
    }

    if (itemRows.length > 0) {
      const totalRow: Array<string | number> = Array(itemHeaders.length).fill("");
      totalRow[1] = isAm ? "ጠቅላላ እቃዎች" : "TOTAL ITEMS";
      totalRow[10] = `${itemRows.length} ${isAm ? "ዝርዝሮች" : "line items"}`;
      totalRow[15] = totalItemQty;
      itemRows.push(totalRow);
    } else {
      itemRows.push([
        isAm ? "ምንም እቃዎች አልተገኙም" : "No parts recorded for matched reports.",
      ]);
    }

    const sheet3Aoa = [...sheet3Header.rows, itemHeaders, ...itemRows];
    const itemsSheet = XLSX.utils.aoa_to_sheet(sheet3Aoa);
    itemsSheet["!merges"] = sheet3Header.merges;
    itemsSheet["!cols"] = autoColsFromAoa(sheet3Aoa, sheet3Header.rows.length);
    XLSX.utils.book_append_sheet(wb, itemsSheet, "Parts Breakdown");
  }

  // =========================================================================
  // Summary & Analytics Sheet
  // =========================================================================
  if (includeSummarySheet) {
    const summaryHeader = buildCorporateHeaderRows(
      isAm ? "ማጠቃለያ እና የቅርንጫፍ/ሰርቬየር ትንተና" : "Executive Summary & Analytics",
      isAm ? "የማጠቃለያ ሪፖርት" : "Management Summary",
      kpiLine,
      6,
      meta,
    );

    const salvageRate =
      data.summary.totalReplaceItems > 0
        ? `${Math.round((data.summary.totalSalvageItems / data.summary.totalReplaceItems) * 100)}%`
        : "0%";

    const summaryBody: Array<Array<string | number>> = [
      [isAm ? "ማጠቃለያ መለኪያዎች" : "Summary Metric", isAm ? "እሴት" : "Value", "", isAm ? "ዝርዝር" : "Notes"],
      [isAm ? "የተጠናቀቁ ሪፖርቶች" : "Finalized Reports", data.summary.totalReports, "", `${isAm ? "ሙሉ" : "Comprehensive"}: ${data.summary.comprehensiveCount} / ${isAm ? "3ኛ ወገን" : "Third Party"}: ${data.summary.thirdPartyCount}`],
      [isAm ? "ጠቅላላ መተኪያ እቃዎች" : "Total Replace Parts", data.summary.totalReplaceItems, "", `${isAm ? "አዲስ" : "New"}: ${data.summary.newPartsCount} / ${isAm ? "ያገለገለ" : "Used"}: ${data.summary.usedPartsCount}`],
      [isAm ? "የመተኪያ ምንጭ" : "Replace Parts Origin Split", `${data.summary.genuinePartsCount} / ${data.summary.localPartsCount}`, "", isAm ? "ኦሪጅናል / ሎካል" : "Genuine OEM / Local"],
      [isAm ? "ጠቅላላ ጥገና እቃዎች" : "Total Repair Parts", data.summary.totalRepairItems, "", ""],
      [isAm ? "ጠቅላላ ቅሪት (Salvage) እቃዎች" : "Total Salvage Recovery Items", data.summary.totalSalvageItems, "", `${data.summary.reportsWithSalvage} ${isAm ? "ሪፖርቶች" : "reports"} (${salvageRate} ${isAm ? "ከመተኪያዎች" : "of replace parts"})`],
      [isAm ? "ቅርንጫፎች / ሰርቬየሮች" : "Branches / Surveyors Active", `${data.summary.uniqueBranches} / ${data.summary.uniqueSurveyors}`, "", ""],
      [],
      [isAm ? "የተተገበሩ ማጣሪያዎች" : "Applied Filter Parameter", isAm ? "ዋጋ" : "Value"],
      ...(meta.filterLabels.length > 0
        ? meta.filterLabels.map((f) => [f.label, f.value])
        : [[isAm ? "ማጣሪያ" : "Filter Scope", isAm ? "ሁሉም የተጠናቀቁ ሪፖርቶች" : "All finalized reports"]]),
    ];

    if (data.summary.branchBreakdown.length > 0) {
      summaryBody.push(
        [],
        [
          isAm ? "ቅርንጫፍ" : "Branch",
          isAm ? "ሪፖርቶች" : "Reports",
          isAm ? "መተኪያ" : "Replace",
          isAm ? "ጥገና" : "Repair",
          isAm ? "ሪከቨሪ (ቅሪት)" : "Salvage",
          isAm ? "ድርሻ %" : "Share %",
        ],
        ...data.summary.branchBreakdown.map((b) => [
          isAm ? b.labelAm : b.labelEn,
          b.reports,
          b.replaceItems,
          b.repairItems,
          b.salvageItems,
          data.summary.totalReports > 0
            ? `${Math.round((b.reports / data.summary.totalReports) * 100)}%`
            : "0%",
        ]),
      );
    }

    if (data.summary.surveyorBreakdown.length > 0) {
      summaryBody.push(
        [],
        [
          isAm ? "ሰርቬየር" : "Surveyor",
          isAm ? "ሪፖርቶች" : "Reports",
          isAm ? "መተኪያ" : "Replace",
          isAm ? "ጥገና" : "Repair",
          isAm ? "ሪከቨሪ (ቅሪት)" : "Salvage",
          isAm ? "ድርሻ %" : "Share %",
        ],
        ...data.summary.surveyorBreakdown.map((s) => [
          s.labelEn,
          s.reports,
          s.replaceItems,
          s.repairItems,
          s.salvageItems,
          data.summary.totalReports > 0
            ? `${Math.round((s.reports / data.summary.totalReports) * 100)}%`
            : "0%",
        ]),
      );
    }

    const summaryAoa = [...summaryHeader.rows, ...summaryBody];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryAoa);
    summarySheet["!merges"] = summaryHeader.merges;
    summarySheet["!cols"] = [
      { wch: 30 },
      { wch: 24 },
      { wch: 14 },
      { wch: 36 },
      { wch: 14 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary & Analytics");
  }

  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new Uint8Array(out);
}
