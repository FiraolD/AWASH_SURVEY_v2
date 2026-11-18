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
  minWidths?: number[],
): XLSX.ColInfo[] {
  const header = aoa[headerRowIdx] ?? [];
  const colCount = Math.max(
    header.length,
    ...aoa.slice(headerRowIdx).map((r) => r.length),
  );
  const widths: XLSX.ColInfo[] = [];

  for (let c = 0; c < colCount; c++) {
    let maxLen = String(header[c] ?? "").length;
    for (let r = headerRowIdx; r < aoa.length; r++) {
      const val = aoa[r]?.[c];
      const len = val == null ? 0 : String(val).length;
      if (len > maxLen) maxLen = len;
    }
    const minW = minWidths?.[c] ?? 10;
    widths.push({ wch: Math.min(46, Math.max(minW, maxLen + 3)) });
  }
  return widths;
}

function buildCorporateHeaderRows(
  title: string,
  subtitle: string,
  kpiSegments: [string, string, string, string],
  colCount: number,
  meta: ExcelExportMeta,
): {
  rows: Array<Array<string | number>>;
  merges: XLSX.Range[];
  rowHeights: XLSX.RowInfo[];
} {
  const isAm = meta.locale === "am";
  const rightKeyCol = Math.max(3, colCount - 2);
  const rightValCol = Math.max(4, colCount - 1);
  const mainEndCol = Math.max(2, rightKeyCol - 1);

  const makeBlank = (): Array<string | number> => Array(colCount).fill("");

  const r0 = makeBlank();
  r0[0] = isAm
    ? "አዋሽ ኢንሹራንስ አ.ማ.  ·  Awash Insurance S.C."
    : "Awash Insurance S.C.";
  r0[rightKeyCol] = isAm ? "ተጠቃሚ :" : "User :";
  r0[rightValCol] = meta.exportedBy;

  const r1 = makeBlank();
  r1[0] = title;
  r1[rightKeyCol] = isAm ? "ቀን :" : "Date :";
  r1[rightValCol] = meta.exportedDate;

  const filterSummary =
    meta.filterLabels.length > 0
      ? meta.filterLabels.map((f) => `${f.label}: ${f.value}`).join("   |   ")
      : isAm
        ? "ሁሉም የተጠናቀቁ ሪፖርቶች"
        : "All Finalized Reports";

  const r2 = makeBlank();
  r2[0] = `${subtitle}   —   ${isAm ? "ማጣሪያዎች" : "Scope"}: ${filterSummary}`;
  r2[rightKeyCol] = isAm ? "ሰዓት :" : "Time :";
  r2[rightValCol] = meta.exportedTime;

  // Row 3: Split KPI Summary across 4 balanced horizontal segments
  const r3 = makeBlank();
  const segSize = Math.max(1, Math.floor(colCount / 4));
  const segStarts = [0, segSize, segSize * 2, segSize * 3];
  const segEnds = [segSize - 1, segSize * 2 - 1, segSize * 3 - 1, colCount - 1];
  kpiSegments.forEach((seg, idx) => {
    const start = Math.min(colCount - 1, segStarts[idx]!);
    r3[start] = seg;
  });

  const r4 = makeBlank();

  const merges: XLSX.Range[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: mainEndCol } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: mainEndCol } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: mainEndCol } },
  ];

  for (let i = 0; i < 4; i++) {
    const s = segStarts[i]!;
    const e = segEnds[i]!;
    if (e > s && s < colCount) {
      merges.push({ s: { r: 3, c: s }, e: { r: 3, c: Math.min(colCount - 1, e) } });
    }
  }

  const rowHeights: XLSX.RowInfo[] = [
    { hpt: 24 },
    { hpt: 22 },
    { hpt: 20 },
    { hpt: 22 },
    { hpt: 10 },
    { hpt: 24 }, // Primary table header row
  ];

  return { rows: [r0, r1, r2, r3, r4], merges, rowHeights };
}

function applyIntegerFormats(ws: XLSX.WorkSheet, startRow: number, numericCols: number[]) {
  const ref = ws["!ref"];
  if (!ref) return;
  const range = XLSX.utils.decode_range(ref);
  for (let r = startRow; r <= range.e.r; r++) {
    for (const c of numericCols) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (cell && typeof cell.v === "number") {
        cell.t = "n";
        cell.z = "#,##0";
      }
    }
  }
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
  return "—";
}

function originLabel(orig: "genuine" | "local" | null, isAm: boolean): string {
  if (orig === "genuine") return isAm ? "ኦሪጅናል" : "Genuine";
  if (orig === "local") return isAm ? "ሎካል" : "Local";
  return "—";
}

export function buildFinalizedReportsWorkbook(
  data: ExportResult,
  filters: ExportFilters,
  meta: ExcelExportMeta,
): Uint8Array {
  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: "Awash Insurance S.C. — Motor Survey Reports",
    Author: "Awash Insurance S.C.",
    CreatedDate: new Date(),
  };

  const isAm = meta.locale === "am";
  const tr = (am: string, en: string) => (isAm ? am : en);
  const exportType = filters.exportType ?? "reports_register";

  const includeReportsSheet =
    exportType === "reports_register" || exportType === "consolidated";
  const includeSalvageSheet =
    exportType === "salvage_detail" || exportType === "consolidated";
  const includeSummarySheet =
    exportType === "executive_summary" || exportType === "consolidated";

  const salvageRate =
    data.summary.totalReplaceItems > 0
      ? Math.round(
          (data.summary.totalSalvageItems / data.summary.totalReplaceItems) * 100,
        )
      : 0;
  const totalSalvageQty = data.salvageItems.reduce(
    (sum, s) => sum + (s.quantity || 1),
    0,
  );

  const defaultKpis: [string, string, string, string] = [
    `${tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports")}: ${data.summary.totalReports}`,
    `${tr("መተኪያ እቃዎች", "Replace Parts")}: ${data.summary.totalReplaceItems} (${tr("አዲስ", "New")} ${data.summary.newPartsCount} / ${tr("ያገለገለ", "Used")} ${data.summary.usedPartsCount})`,
    `${tr("ጥገና እቃዎች", "Repair Parts")}: ${data.summary.totalRepairItems} · ${tr("ቅርንጫፎች", "Branches")}: ${data.summary.uniqueBranches}`,
    `${tr("ቅሪት (Salvage)", "Salvage Recovery")}: ${data.summary.totalSalvageItems} (${salvageRate}%)`,
  ];

  // =========================================================================
  // SHEET 1: Finalized Survey Reports Register
  // =========================================================================
  if (includeReportsSheet) {
    const reportHeaders = [
      "#",
      tr("የሪፖርት ቁጥር", "Report No."),
      tr("ክሌም መለያ", "Claim Ref"),
      tr("የሪፖርት ቀን", "Report Date"),
      tr("የተጠናቀቀበት ጊዜ", "Finalized At"),
      tr("ቅርንጫፍ ኮድ", "Branch Code"),
      tr("ቅርንጫፍ ስም", "Branch Name"),
      tr("ሰርቬየር", "Surveyor Name"),
      tr("ስልክ", "Surveyor Phone"),
      tr("ሽፋን", "Coverage"),
      tr("ሰሌዳ ቁጥር", "Plate No."),
      tr("የተሽከርካሪ ዓይነት", "Vehicle Type"),
      tr("ሞዴል", "Model"),
      tr("ዓ.ም", "Mfg Year"),
      tr("ሻሲ ቁጥር", "Chassis No."),
      tr("ሞተር ቁጥር", "Engine No."),
      tr("መተኪያ", "Replace Qty"),
      tr("ጥገና", "Repair Qty"),
      tr("ሪከቨሪ (ቅሪት)", "Salvage Qty"),
      tr("ጠቅላላ እቃዎች", "Total Parts"),
      tr("አስተያየት", "Report Remarks"),
    ];

    const sheet1Header = buildCorporateHeaderRows(
      tr(
        "የተጠናቀቁ የተሽከርካሪ ጉዳት ዳሰሳ ሪፖርቶች መዝገብ",
        "Finalized Motor Damage Survey Reports Register",
      ),
      tr("የተጠናቀቁ ሪፖርቶች ዝርዝር", "Finalized Survey Reports"),
      defaultKpis,
      reportHeaders.length,
      meta,
    );

    const reportDataRows: Array<Array<string | number>> = data.rows.map((r, idx) => [
      idx + 1,
      r.reportNo,
      r.claimRef ?? "—",
      r.reportDate,
      r.finalizedAt ? r.finalizedAt.slice(0, 16).replace("T", " ") : "—",
      r.branchCode,
      isAm ? r.branchNameAm : r.branchNameEn,
      r.surveyorName || "—",
      r.surveyorPhone ?? "—",
      coverageLabel(r.coverage, isAm),
      r.plateNo || "—",
      r.vehicleType || "—",
      r.model || "—",
      r.manufactureYear ?? "—",
      r.chassisNo || "—",
      r.engineNo ?? "—",
      r.replaceCount,
      r.repairCount,
      r.salvageCount,
      r.totalItemsCount,
      r.remarks ?? "—",
    ]);

    if (reportDataRows.length > 0) {
      const totalsRow: Array<string | number> = Array(reportHeaders.length).fill("");
      totalsRow[1] = `${tr("ጠቅላላ ድምር", "TOTAL")} (${data.rows.length})`;
      totalsRow[16] = data.summary.totalReplaceItems;
      totalsRow[17] = data.summary.totalRepairItems;
      totalsRow[18] = data.summary.totalSalvageItems;
      totalsRow[19] = data.summary.totalReplaceItems + data.summary.totalRepairItems;
      reportDataRows.push(totalsRow);
    } else {
      reportDataRows.push([
        tr(
          "በተመረጡት ማጣሪያዎች ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም።",
          "No finalized reports matched these filters.",
        ),
      ]);
    }

    const headerIdx = sheet1Header.rows.length;
    const sheet1Aoa = [...sheet1Header.rows, reportHeaders, ...reportDataRows];
    const reportsSheet = XLSX.utils.aoa_to_sheet(sheet1Aoa);
    reportsSheet["!merges"] = sheet1Header.merges;
    reportsSheet["!cols"] = autoColsFromAoa(sheet1Aoa, headerIdx, [
      6, 16, 13, 12, 17, 11, 20, 18, 14, 14, 14, 15, 14, 9, 19, 15, 11, 11, 12, 11, 24,
    ]);
    reportsSheet["!rows"] = sheet1Header.rowHeights;
    reportsSheet["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: headerIdx, c: 0 },
        e: { r: headerIdx, c: reportHeaders.length - 1 },
      }),
    };
    applyIntegerFormats(reportsSheet, headerIdx + 1, [0, 16, 17, 18, 19]);
    XLSX.utils.book_append_sheet(wb, reportsSheet, "Finalized Reports");
  }

  // =========================================================================
  // SHEET 2: Detailed Salvage / Company-Recovery Parts Report
  // =========================================================================
  if (includeSalvageSheet) {
    const salvageHeaders = [
      "#",
      tr("የእቃ ስም (እንግሊዝኛ)", "Part Name (EN)"),
      tr("የእቃ ስም (አማርኛ)", "Part Name (AM)"),
      tr("በሪፖርት ተ.ቁ", "Pos #"),
      tr("ሁኔታ", "Condition"),
      tr("ምንጭ", "Origin"),
      tr("ብዛት", "Qty"),
      tr("የእቃ መግለጫ", "Part Remark"),
      tr("የሪፖርት ቁጥር", "Report No."),
      tr("የሪፖርት ቀን", "Report Date"),
      tr("የተጠናቀቀበት ጊዜ", "Finalized At"),
      tr("ክሌም መለያ", "Claim Ref"),
      tr("ሽፋን", "Coverage"),
      tr("ቅርንጫፍ ኮድ", "Branch Code"),
      tr("ቅርንጫፍ ስም", "Branch Name"),
      tr("ሰርቬየር ስም", "Surveyor Name"),
      tr("የሰርቬየር ስልክ", "Surveyor Phone"),
      tr("ሰሌዳ ቁጥር", "Plate No."),
      tr("የተሽከርካሪ ዓይነት", "Vehicle Type"),
      tr("ሞዴል", "Model"),
      tr("ዓ.ም", "Mfg Year"),
      tr("ሻሲ ቁጥር", "Chassis No."),
      tr("ሞተር ቁጥር", "Engine No."),
    ];

    const salvageKpis: [string, string, string, string] = [
      `${tr("ጠቅላላ የቅሪት እቃዎች", "Total Salvage Items")}: ${data.salvageItems.length} (${tr("ብዛት", "Qty")}: ${totalSalvageQty})`,
      `${tr("ቅሪት ያላቸው ሪፖርቶች", "Reports with Salvage")}: ${data.summary.reportsWithSalvage} / ${data.summary.totalReports}`,
      `${tr("የመመለስ ምጣኔ", "Recovery Rate")}: ${salvageRate}%`,
      `${tr("ቅርንጫፎች / ሰርቬየሮች", "Branches / Surveyors")}: ${data.summary.uniqueBranches} / ${data.summary.uniqueSurveyors}`,
    ];

    const sheet2Header = buildCorporateHeaderRows(
      tr(
        "ለኩባንያ የሚመለሱ የቅሪት (Salvage) እቃዎች ዝርዝር ሪፖርት",
        "Detailed Salvage & Company-Recovery Parts Report",
      ),
      tr("የቅሪት እቃዎች መቆጣጠሪያ", "Salvage Recovery Register"),
      salvageKpis,
      salvageHeaders.length,
      meta,
    );

    const salvageDataRows: Array<Array<string | number>> = data.salvageItems.map((s, idx) => [
      idx + 1,
      s.partNameEn || "—",
      s.partNameAm || "—",
      s.position,
      conditionLabel(s.condition, isAm),
      originLabel(s.origin, isAm),
      s.quantity,
      s.remark ?? "—",
      s.reportNo,
      s.reportDate,
      s.finalizedAt ? s.finalizedAt.slice(0, 16).replace("T", " ") : "—",
      s.claimRef ?? "—",
      coverageLabel(s.coverage, isAm),
      s.branchCode,
      isAm ? s.branchNameAm : s.branchNameEn,
      s.surveyorName || "—",
      s.surveyorPhone ?? "—",
      s.plateNo || "—",
      s.vehicleType || "—",
      s.model || "—",
      s.manufactureYear ?? "—",
      s.chassisNo || "—",
      s.engineNo ?? "—",
    ]);

    if (salvageDataRows.length > 0) {
      const totalRow: Array<string | number> = Array(salvageHeaders.length).fill("");
      totalRow[1] = `${tr("ጠቅላላ ቅሪት እቃዎች", "TOTAL SALVAGE")} (${data.salvageItems.length})`;
      totalRow[6] = totalSalvageQty;
      salvageDataRows.push(totalRow);
    } else {
      salvageDataRows.push([
        tr(
          "በተመረጡት ሪፖርቶች ውስጥ ለኩባንያ የሚመለስ ቅሪት እቃ አልተመዘገበም።",
          "No salvage/recovery items recorded for the matched finalized reports.",
        ),
      ]);
    }

    const headerIdx = sheet2Header.rows.length;
    const sheet2Aoa = [...sheet2Header.rows, salvageHeaders, ...salvageDataRows];
    const salvageSheet = XLSX.utils.aoa_to_sheet(sheet2Aoa);
    salvageSheet["!merges"] = sheet2Header.merges;
    salvageSheet["!cols"] = autoColsFromAoa(sheet2Aoa, headerIdx, [
      6, 22, 20, 8, 11, 11, 8, 22, 16, 12, 17, 13, 14, 11, 20, 18, 14, 14, 15, 14, 9, 19, 15,
    ]);
    salvageSheet["!rows"] = sheet2Header.rowHeights;
    salvageSheet["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: headerIdx, c: 0 },
        e: { r: headerIdx, c: salvageHeaders.length - 1 },
      }),
    };
    applyIntegerFormats(salvageSheet, headerIdx + 1, [0, 3, 6]);
    XLSX.utils.book_append_sheet(wb, salvageSheet, "Salvage Items");
  }

  // =========================================================================
  // SHEET 3: Executive Summary & Analytics
  // =========================================================================
  if (includeSummarySheet) {
    const summaryHeader = buildCorporateHeaderRows(
      tr(
        "የቅርንጫፍ እና የሰርቬየር አፈጻጸም ማጠቃለያ ሪፖርት",
        "Executive Branch & Surveyor Analytics Summary",
      ),
      tr("የማጠቃለያ ሪፖርት", "Management Summary & Analytics"),
      defaultKpis,
      6,
      meta,
    );

    const summaryBody: Array<Array<string | number>> = [
      [
        tr("ማጠቃለያ መለኪያዎች", "Key Performance Metric"),
        tr("እሴት", "Value"),
        "",
        tr("ዝርዝር ማብራሪያ", "Notes"),
        "",
        "",
      ],
      [
        tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports"),
        data.summary.totalReports,
        "",
        `${tr("ሙሉ", "Comprehensive")}: ${data.summary.comprehensiveCount}  ·  ${tr("3ኛ ወገን", "Third Party")}: ${data.summary.thirdPartyCount}`,
        "",
        "",
      ],
      [
        tr("ጠቅላላ መተኪያ እቃዎች", "Total Replace Parts"),
        data.summary.totalReplaceItems,
        "",
        `${tr("አዲስ", "New")}: ${data.summary.newPartsCount} / ${tr("ያገለገለ", "Used")}: ${data.summary.usedPartsCount}  |  ${tr("ኦሪጅናል", "Genuine")}: ${data.summary.genuinePartsCount} / ${tr("ሎካል", "Local")}: ${data.summary.localPartsCount}`,
        "",
        "",
      ],
      [
        tr("ጠቅላላ ጥገና እቃዎች", "Total Repair Parts"),
        data.summary.totalRepairItems,
        "",
        `${tr("አማካይ በአንድ ሪፖርት", "Avg per report")}: ${data.summary.totalReports > 0 ? (data.summary.totalRepairItems / data.summary.totalReports).toFixed(1) : "0"}`,
        "",
        "",
      ],
      [
        tr("ጠቅላላ ቅሪት (Salvage) እቃዎች", "Total Salvage Recovery Items"),
        data.summary.totalSalvageItems,
        "",
        `${data.summary.reportsWithSalvage} ${tr("ሪፖርቶች", "reports")} (${salvageRate}% ${tr("ከመተኪያዎች", "of replace parts")})`,
        "",
        "",
      ],
      [
        tr("ቅርንጫፎች / ሰርቬየሮች", "Branches / Surveyors Active"),
        `${data.summary.uniqueBranches} / ${data.summary.uniqueSurveyors}`,
        "",
        tr("በተመረጠው ወሰን ውስጥ", "Contributing within selected scope"),
        "",
        "",
      ],
      [],
      [tr("የተተገበሩ ማጣሪያዎች", "Applied Filter Parameter"), tr("ዋጋ", "Value")],
      ...(meta.filterLabels.length > 0
        ? meta.filterLabels.map((f) => [f.label, f.value])
        : [[tr("ማጣሪያ", "Filter Scope"), tr("ሁሉም የተጠናቀቁ ሪፖርቶች", "All Finalized Reports")]]),
    ];

    if (data.summary.branchBreakdown.length > 0) {
      summaryBody.push(
        [],
        [
          tr("ቅርንጫፍ", "Branch Breakdown"),
          tr("ሪፖርቶች", "Reports"),
          tr("መተኪያ", "Replace"),
          tr("ጥገና", "Repair"),
          tr("ሪከቨሪ (ቅሪት)", "Salvage"),
          tr("ድርሻ %", "Share %"),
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
        [
          tr("ጠቅላላ", "TOTAL"),
          data.summary.totalReports,
          data.summary.totalReplaceItems,
          data.summary.totalRepairItems,
          data.summary.totalSalvageItems,
          "100%",
        ],
      );
    }

    if (data.summary.surveyorBreakdown.length > 0) {
      summaryBody.push(
        [],
        [
          tr("ሰርቬየር", "Surveyor Activity Breakdown"),
          tr("ሪፖርቶች", "Reports"),
          tr("መተኪያ", "Replace"),
          tr("ጥገና", "Repair"),
          tr("ሪከቨሪ (ቅሪት)", "Salvage"),
          tr("ድርሻ %", "Share %"),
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
        [
          tr("ጠቅላላ", "TOTAL"),
          data.summary.totalReports,
          data.summary.totalReplaceItems,
          data.summary.totalRepairItems,
          data.summary.totalSalvageItems,
          "100%",
        ],
      );
    }

    const headerIdx = summaryHeader.rows.length;
    const summaryAoa = [...summaryHeader.rows, ...summaryBody];
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryAoa);

    const extraMerges: XLSX.Range[] = [...summaryHeader.merges];
    for (let r = headerIdx; r <= headerIdx + 5; r++) {
      extraMerges.push({ s: { r, c: 3 }, e: { r, c: 5 } });
    }
    summarySheet["!merges"] = extraMerges;
    summarySheet["!cols"] = [
      { wch: 32 },
      { wch: 22 },
      { wch: 14 },
      { wch: 20 },
      { wch: 14 },
      { wch: 14 },
    ];
    summarySheet["!rows"] = summaryHeader.rowHeights;
    applyIntegerFormats(summarySheet, headerIdx + 1, [1, 2, 3, 4]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary & Analytics");
  }

  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new Uint8Array(out);
}
