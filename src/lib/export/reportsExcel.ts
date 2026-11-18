import ExcelJS from "exceljs";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ExportFilters, ExportResult } from "@/server/queries/reports";

export interface ExcelExportMeta {
  locale: "en" | "am";
  exportedBy: string;
  exportedAt: string;
  exportedDate: string;
  exportedTime: string;
  filterLabels: Array<{ label: string; value: string }>;
}

const FONT_NAME = "Calibri";

const PALETTE = {
  navyDark: "FF0F172A",
  slate700: "FF334155",
  slate600: "FF475569",
  slate500: "FF64748B",
  borderLight: "FFE2E8F0",
  borderMed: "FFCBD5E1",
  white: "FFFFFFFF",
  zebraBlue: "FFF8FAFC",
  zebraAmber: "FFFFFBEB",
  zebraTeal: "FFF0FDFA",

  // Theme Accents
  bluePrimary: "FF005BAA",
  blueDark: "FF00407A",
  blueSoft: "FFEFF6FF",
  skySoft: "FFE0F2FE",
  skyText: "FF0369A1",

  amberPrimary: "FF92400E",
  amberText: "FFB45309",
  amberSoft: "FFFEF3C7",
  amberRowTint: "FFFFFBEB",

  tealPrimary: "FF0F766E",
  tealSoft: "FFCCFBF1",

  greenText: "FF15803D",
  greenSoft: "FFDCFCE7",

  redText: "FFDC2626",
  redDark: "FF991B1B",
  redSoft: "FFFEE2E2",

  totalBg: "FFE2E8F0",
  totalAmberBg: "FFFDE68A",
};

const THIN_BORDER: Partial<ExcelJS.Border> = {
  style: "thin",
  color: { argb: PALETTE.borderLight },
};

const HEADER_BORDER: Partial<ExcelJS.Border> = {
  style: "thin",
  color: { argb: PALETTE.borderMed },
};

function loadLogoAsset(): { base64: string; extension: "jpeg" | "png" } | null {
  const candidates = [
    join(process.cwd(), "public", "logo.jpg"),
    join(process.cwd(), "public", "logo.jpeg"),
    join(process.cwd(), "public", "logo.png"),
  ];
  for (const p of candidates) {
    if (!existsSync(p)) continue;
    try {
      const buf = readFileSync(p);
      if (buf.length < 4) continue;
      const isPng =
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
      if (!isPng && !isJpeg) continue;
      return {
        base64: buf.toString("base64"),
        extension: isPng ? "png" : "jpeg",
      };
    } catch {
      // ignore read errors
    }
  }
  return null;
}

const CACHED_LOGO = loadLogoAsset();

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

type KpiSegment = {
  label: string;
  fillArgb: string;
  textArgb: string;
};

/**
 * Renders a corporate 3-zone header block (Rows 1..3), Filter Ribbon (Row 4),
 * Color-coded 4-part KPI Strip (Row 5), and Spacer (Row 6).
 * Returns the 1-indexed row number where the primary table header should start (Row 7).
 */
function applyCorporateHeader(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  opts: {
    title: string;
    subtitle: string;
    accentColor: string;
    colCount: number;
    meta: ExcelExportMeta;
    kpis: [KpiSegment, KpiSegment, KpiSegment, KpiSegment];
  },
): number {
  const { title, subtitle, accentColor, colCount, meta, kpis } = opts;
  const isAm = meta.locale === "am";

  // Page Setup for crisp landscape printing
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.45,
      bottom: 0.45,
      header: 0.2,
      footer: 0.2,
    },
  };
  ws.views = [{ state: "frozen", ySplit: 7, showGridLines: true }];

  // Zone math: Cols 1..2 = Logo, Cols 3..(colCount-2) = Center Titles, Cols (colCount-1)..colCount = Metadata Box
  const metaKeyCol = Math.max(4, colCount - 1);
  const metaValCol = Math.max(5, colCount);
  const centerStartCol = 3;
  const centerEndCol = Math.max(3, metaKeyCol - 1);

  ws.getRow(1).height = 24;
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 18;
  ws.getRow(4).height = 20;
  ws.getRow(5).height = 24;
  ws.getRow(6).height = 8;

  // Merge Left Logo Box (A1:B3)
  ws.mergeCells(1, 1, 3, 2);
  for (let r = 1; r <= 3; r++) {
    for (let c = 1; c <= 2; c++) {
      const cell = ws.getCell(r, c);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.white } };
      cell.border = {
        bottom: r === 3 ? { style: "medium", color: { argb: accentColor } } : undefined,
      };
    }
  }
  if (CACHED_LOGO) {
    try {
      const imgId = wb.addImage({
        base64: CACHED_LOGO.base64,
        extension: CACHED_LOGO.extension,
      });
      ws.addImage(imgId, {
        tl: { col: 0.25, row: 0.2 },
        ext: { width: 52, height: 52 },
      });
    } catch {
      ws.getCell(1, 1).value = "AWASH";
    }
  } else {
    ws.getCell(1, 1).value = "Awash Insurance S.C.";
  }

  // Merge Center Corporate Titles
  for (let r = 1; r <= 3; r++) {
    if (centerEndCol >= centerStartCol) {
      ws.mergeCells(r, centerStartCol, r, centerEndCol);
    }
    for (let c = centerStartCol; c <= centerEndCol; c++) {
      const cell = ws.getCell(r, c);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.white } };
      if (r === 3) {
        cell.border = { bottom: { style: "medium", color: { argb: accentColor } } };
      }
    }
  }

  const c1 = ws.getCell(1, centerStartCol);
  c1.value = isAm
    ? "አዋሽ ኢንሹራንስ አ.ማ.  ·  Awash Insurance S.C."
    : "Awash Insurance S.C.";
  c1.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: PALETTE.navyDark } };
  c1.alignment = { horizontal: "center", vertical: "middle" };

  const c2 = ws.getCell(2, centerStartCol);
  c2.value = title;
  c2.font = { name: FONT_NAME, size: 11.5, bold: true, color: { argb: accentColor } };
  c2.alignment = { horizontal: "center", vertical: "middle" };

  const c3 = ws.getCell(3, centerStartCol);
  c3.value = subtitle;
  c3.font = { name: FONT_NAME, size: 9, italic: true, color: { argb: PALETTE.slate500 } };
  c3.alignment = { horizontal: "center", vertical: "middle" };

  // Right Metadata Box (User / Date / Time)
  const metaRows: Array<[string, string]> = [
    [isAm ? "ተጠቃሚ :" : "User :", meta.exportedBy],
    [isAm ? "ቀን :" : "Date :", meta.exportedDate],
    [isAm ? "ሰዓት :" : "Time :", meta.exportedTime],
  ];
  metaRows.forEach(([k, v], idx) => {
    const r = idx + 1;
    const keyCell = ws.getCell(r, metaKeyCol);
    const valCell = ws.getCell(r, metaValCol);

    keyCell.value = k;
    keyCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: PALETTE.slate600 } };
    keyCell.alignment = { horizontal: "right", vertical: "middle" };
    keyCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.zebraBlue } };

    valCell.value = v;
    valCell.font = { name: FONT_NAME, size: 9, bold: true, color: { argb: PALETTE.navyDark } };
    valCell.alignment = { horizontal: "left", vertical: "middle" };
    valCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.zebraBlue } };

    const topB = r === 1 ? HEADER_BORDER : THIN_BORDER;
    const botB = r === 3 ? { style: "medium" as const, color: { argb: accentColor } } : THIN_BORDER;
    keyCell.border = { top: topB, bottom: botB, left: HEADER_BORDER };
    valCell.border = { top: topB, bottom: botB, right: HEADER_BORDER };
  });

  // Row 4: Filter Scope Ribbon
  ws.mergeCells(4, 1, 4, colCount);
  const filterSummary =
    meta.filterLabels.length > 0
      ? meta.filterLabels.map((f) => `${f.label}: ${f.value}`).join("   |   ")
      : isAm
        ? "ሁሉም የተጠናቀቁ ሪፖርቶች"
        : "All Finalized Reports";
  const scopeCell = ws.getCell(4, 1);
  scopeCell.value = `${isAm ? "የሪፖርት ማጣሪያዎች:" : "Report Scope:"}   ${filterSummary}`;
  scopeCell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: PALETTE.slate700 } };
  scopeCell.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  for (let c = 1; c <= colCount; c++) {
    const cell = ws.getCell(4, c);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.zebraBlue } };
    cell.border = { bottom: HEADER_BORDER };
  }

  // Row 5: 4 Color-Coded KPI Cards across columns
  const step = Math.max(1, Math.floor(colCount / 4));
  const ranges: Array<[number, number]> = [
    [1, step],
    [step + 1, step * 2],
    [step * 2 + 1, step * 3],
    [step * 3 + 1, colCount],
  ];
  kpis.forEach((kpi, idx) => {
    const [sCol, eCol] = ranges[idx]!;
    if (eCol > sCol) {
      ws.mergeCells(5, sCol, 5, eCol);
    }
    const cell = ws.getCell(5, sCol);
    cell.value = kpi.label;
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: kpi.textArgb } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    for (let c = sCol; c <= eCol; c++) {
      const segCell = ws.getCell(5, c);
      segCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: kpi.fillArgb } };
      segCell.border = {
        top: HEADER_BORDER,
        bottom: HEADER_BORDER,
        left: c === sCol ? HEADER_BORDER : undefined,
        right: c === eCol ? HEADER_BORDER : undefined,
      };
    }
  });

  return 7;
}

function setAutoColWidths(
  ws: ExcelJS.Worksheet,
  colConfigs: Array<{ min: number; max: number; align: "left" | "center" | "right"; numFmt?: string }>,
  startRow: number,
) {
  colConfigs.forEach((cfg, idx) => {
    const colNum = idx + 1;
    let longest = 0;
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber < startRow) return;
      const val = row.getCell(colNum).value;
      if (val == null) return;
      const lines = String(val).split("\n");
      for (const line of lines) {
        if (line.length > longest) longest = line.length;
      }
    });
    const width = Math.min(cfg.max, Math.max(cfg.min, longest + 3.5));
    const col = ws.getColumn(colNum);
    col.width = width;
    if (cfg.numFmt) col.numFmt = cfg.numFmt;
  });
}

export async function buildFinalizedReportsWorkbook(
  data: ExportResult,
  filters: ExportFilters,
  meta: ExcelExportMeta,
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Awash Insurance S.C.";
  wb.created = new Date();
  wb.modified = new Date();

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

  const defaultKpis: [KpiSegment, KpiSegment, KpiSegment, KpiSegment] = [
    {
      label: `${tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports")}: ${data.summary.totalReports}`,
      fillArgb: PALETTE.greenSoft,
      textArgb: PALETTE.greenText,
    },
    {
      label: `${tr("መተኪያ እቃዎች", "Replace Parts")}: ${data.summary.totalReplaceItems} (${tr("አዲስ", "New")} ${data.summary.newPartsCount} / ${tr("ያገለገለ", "Used")} ${data.summary.usedPartsCount})`,
      fillArgb: PALETTE.redSoft,
      textArgb: PALETTE.redDark,
    },
    {
      label: `${tr("ጥገና እቃዎች", "Repair Parts")}: ${data.summary.totalRepairItems} · ${tr("ቅርንጫፎች", "Branches")}: ${data.summary.uniqueBranches}`,
      fillArgb: PALETTE.blueSoft,
      textArgb: PALETTE.bluePrimary,
    },
    {
      label: `${tr("ቅሪት (Salvage)", "Salvage Recovery")}: ${data.summary.totalSalvageItems} (${salvageRate}%)`,
      fillArgb: PALETTE.amberSoft,
      textArgb: PALETTE.amberPrimary,
    },
  ];

  // =========================================================================
  // SHEET 1: Finalized Survey Reports Register
  // =========================================================================
  if (includeReportsSheet) {
    const ws = wb.addWorksheet("Finalized Reports", {
      properties: { tabColor: { argb: PALETTE.bluePrimary } },
    });

    const cols: Array<{
      header: string;
      min: number;
      max: number;
      align: "left" | "center" | "right";
      numFmt?: string;
    }> = [
      { header: "#", min: 5, max: 7, align: "right", numFmt: "#,##0" },
      { header: tr("የሪፖርት ቁጥር", "Report No."), min: 16, max: 22, align: "left" },
      { header: tr("ክሌም መለያ", "Claim Ref"), min: 13, max: 18, align: "left" },
      { header: tr("የሪፖርት ቀን", "Report Date"), min: 12, max: 14, align: "center" },
      { header: tr("ቅርንጫፍ ኮድ", "Branch"), min: 10, max: 12, align: "center" },
      { header: tr("ቅርንጫፍ ስም", "Branch Name"), min: 18, max: 26, align: "left" },
      { header: tr("ሰርቬየር", "Surveyor Name"), min: 18, max: 26, align: "left" },
      { header: tr("ስልክ", "Surveyor Phone"), min: 14, max: 17, align: "center" },
      { header: tr("ሽፋን", "Coverage"), min: 14, max: 17, align: "center" },
      { header: tr("ሰሌዳ ቁጥር", "Plate No."), min: 14, max: 18, align: "center" },
      { header: tr("የተሽከርካሪ ዓይነት", "Vehicle Type"), min: 15, max: 22, align: "left" },
      { header: tr("ሞዴል", "Model"), min: 14, max: 22, align: "left" },
      { header: tr("ዓ.ም", "Mfg Year"), min: 9, max: 11, align: "center" },
      { header: tr("ሻሲ ቁጥር", "Chassis No."), min: 19, max: 25, align: "left" },
      { header: tr("ሞተር ቁጥር", "Engine No."), min: 15, max: 20, align: "left" },
      { header: tr("መተኪያ", "Replace Qty"), min: 11, max: 14, align: "right", numFmt: "#,##0" },
      { header: tr("ጥገና", "Repair Qty"), min: 11, max: 14, align: "right", numFmt: "#,##0" },
      { header: tr("ሪከቨሪ (ቅሪት)", "Salvage Qty"), min: 11, max: 14, align: "right", numFmt: "#,##0" },
      { header: tr("ጠቅላላ እቃዎች", "Total Parts"), min: 11, max: 14, align: "right", numFmt: "#,##0" },
      { header: tr("አስተያየት", "Report Remarks"), min: 22, max: 40, align: "left" },
    ];

    const headerRowNum = applyCorporateHeader(wb, ws, {
      title: tr(
        "የተጠናቀቁ የተሽከርካሪ ጉዳት ዳሰሳ ሪፖርቶች መዝገብ",
        "Finalized Motor Damage Survey Reports Register",
      ),
      subtitle: tr(
        "የካሳ እና የቴክኒክ ምርመራ የስራ ክፍል — የተጠናቀቁ ሪፖርቶች ዝርዝር",
        "Motor Claims & Technical Assessment · Finalized Survey Reports",
      ),
      accentColor: PALETTE.bluePrimary,
      colCount: cols.length,
      meta,
      kpis: defaultKpis,
    });

    const headerRow = ws.getRow(headerRowNum);
    headerRow.height = 26;
    cols.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.white } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.bluePrimary } };
      cell.alignment = { horizontal: col.align, vertical: "middle", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: PALETTE.blueDark } },
        bottom: { style: "medium", color: { argb: PALETTE.blueDark } },
        left: { style: "thin", color: { argb: PALETTE.blueDark } },
        right: { style: "thin", color: { argb: PALETTE.blueDark } },
      };
    });

    ws.autoFilter = {
      from: { row: headerRowNum, column: 1 },
      to: { row: headerRowNum, column: cols.length },
    };

    if (data.rows.length === 0) {
      const emptyRow = ws.getRow(headerRowNum + 1);
      emptyRow.height = 28;
      ws.mergeCells(headerRowNum + 1, 1, headerRowNum + 1, cols.length);
      const cell = emptyRow.getCell(1);
      cell.value = tr(
        "በተመረጡት ማጣሪያዎች ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም።",
        "No finalized reports match the selected filter criteria.",
      );
      cell.font = { name: FONT_NAME, size: 10, italic: true, color: { argb: PALETTE.slate500 } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    } else {
      data.rows.forEach((r, idx) => {
        const rowNum = headerRowNum + 1 + idx;
        const row = ws.getRow(rowNum);
        const zebraBg = idx % 2 === 1 ? PALETTE.zebraBlue : PALETTE.white;

        const values: Array<string | number> = [
          idx + 1,
          r.reportNo,
          r.claimRef ?? "—",
          r.reportDate,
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
        ];

        row.height = r.remarks && r.remarks.length > 42 ? 32 : 21;

        values.forEach((val, cIdx) => {
          const cell = row.getCell(cIdx + 1);
          const align = cols[cIdx]!.align;
          cell.value = val;
          cell.alignment = { horizontal: align, vertical: "middle", wrapText: true };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebraBg } };
          cell.border = {
            top: THIN_BORDER,
            bottom: THIN_BORDER,
            left: THIN_BORDER,
            right: THIN_BORDER,
          };

          // Semantic column coloring for instant readability
          if (cIdx === 0) {
            cell.font = { name: FONT_NAME, size: 9.5, color: { argb: PALETTE.slate500 } };
          } else if (cIdx === 1) {
            cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.bluePrimary } };
          } else if (cIdx === 4 || cIdx === 9) {
            cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
          } else if (cIdx === 8) {
            if (r.coverage === "comprehensive") {
              cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.skySoft } };
              cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: PALETTE.skyText } };
            } else {
              cell.font = { name: FONT_NAME, size: 9.5, color: { argb: PALETTE.slate600 } };
            }
          } else if (cIdx === 15) {
            cell.font = { name: FONT_NAME, size: 10, bold: r.replaceCount > 0, color: { argb: r.replaceCount > 0 ? PALETTE.redText : PALETTE.slate500 } };
          } else if (cIdx === 16) {
            cell.font = { name: FONT_NAME, size: 10, bold: r.repairCount > 0, color: { argb: r.repairCount > 0 ? PALETTE.bluePrimary : PALETTE.slate500 } };
          } else if (cIdx === 17) {
            if (r.salvageCount > 0) {
              cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.amberSoft } };
              cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.amberPrimary } };
            } else {
              cell.font = { name: FONT_NAME, size: 10, color: { argb: PALETTE.slate500 } };
            }
          } else if (cIdx === 18) {
            cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
          } else {
            cell.font = { name: FONT_NAME, size: 9.5, color: { argb: PALETTE.navyDark } };
          }
        });
      });

      // Totals Row
      const totalRowNum = headerRowNum + 1 + data.rows.length;
      const totalRow = ws.getRow(totalRowNum);
      totalRow.height = 24;
      for (let c = 1; c <= cols.length; c++) {
        const cell = totalRow.getCell(c);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.totalBg } };
        cell.border = {
          top: { style: "thin", color: { argb: PALETTE.slate600 } },
          bottom: { style: "double", color: { argb: PALETTE.navyDark } },
          left: THIN_BORDER,
          right: THIN_BORDER,
        };
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
        cell.alignment = { horizontal: cols[c - 1]!.align, vertical: "middle" };
      }
      totalRow.getCell(2).value = `${tr("ጠቅላላ ድምር", "TOTAL")} (${data.rows.length})`;
      totalRow.getCell(16).value = data.summary.totalReplaceItems;
      totalRow.getCell(16).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.redDark } };
      totalRow.getCell(17).value = data.summary.totalRepairItems;
      totalRow.getCell(17).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.bluePrimary } };
      totalRow.getCell(18).value = data.summary.totalSalvageItems;
      totalRow.getCell(18).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.amberPrimary } };
      totalRow.getCell(19).value = data.summary.totalReplaceItems + data.summary.totalRepairItems;
    }

    setAutoColWidths(ws, cols, headerRowNum);
  }

  // =========================================================================
  // SHEET 2: Detailed Salvage / Company-Recovery Parts Report
  // =========================================================================
  if (includeSalvageSheet) {
    const ws = wb.addWorksheet("Salvage Items", {
      properties: { tabColor: { argb: PALETTE.amberPrimary } },
    });

    const cols: Array<{
      header: string;
      min: number;
      max: number;
      align: "left" | "center" | "right";
      numFmt?: string;
    }> = [
      { header: "#", min: 5, max: 7, align: "right", numFmt: "#,##0" },
      { header: tr("የእቃ ስም (እንግሊዝኛ)", "Part Name (EN)"), min: 22, max: 32, align: "left" },
      { header: tr("የእቃ ስም (አማርኛ)", "Part Name (AM)"), min: 20, max: 30, align: "left" },
      { header: tr("ተ.ቁ", "Pos #"), min: 7, max: 9, align: "center", numFmt: "#,##0" },
      { header: tr("ሁኔታ", "Condition"), min: 10, max: 13, align: "center" },
      { header: tr("ምንጭ", "Origin"), min: 10, max: 13, align: "center" },
      { header: tr("ብዛት", "Qty"), min: 8, max: 10, align: "right", numFmt: "#,##0" },
      { header: tr("የእቃ መግለጫ", "Part Remark"), min: 18, max: 34, align: "left" },
      { header: tr("የሪፖርት ቁጥር", "Report No."), min: 16, max: 22, align: "left" },
      { header: tr("የሪፖርት ቀን", "Report Date"), min: 12, max: 14, align: "center" },
      { header: tr("ክሌም መለያ", "Claim Ref"), min: 13, max: 18, align: "left" },
      { header: tr("ሽፋን", "Coverage"), min: 14, max: 16, align: "center" },
      { header: tr("ቅርንጫፍ ኮድ", "Branch"), min: 10, max: 12, align: "center" },
      { header: tr("ቅርንጫፍ ስም", "Branch Name"), min: 18, max: 26, align: "left" },
      { header: tr("ሰርቬየር ስም", "Surveyor Name"), min: 18, max: 26, align: "left" },
      { header: tr("የሰርቬየር ስልክ", "Surveyor Phone"), min: 14, max: 17, align: "center" },
      { header: tr("ሰሌዳ ቁጥር", "Plate No."), min: 14, max: 18, align: "center" },
      { header: tr("የተሽከርካሪ ዓይነት", "Vehicle Type"), min: 14, max: 20, align: "left" },
      { header: tr("ሞዴል", "Model"), min: 14, max: 20, align: "left" },
      { header: tr("ዓ.ም", "Year"), min: 8, max: 10, align: "center" },
      { header: tr("ሻሲ ቁጥር", "Chassis No."), min: 18, max: 24, align: "left" },
    ];

    const salvageKpis: [KpiSegment, KpiSegment, KpiSegment, KpiSegment] = [
      {
        label: `${tr("ጠቅላላ የቅሪት እቃዎች", "Total Salvage Items")}: ${data.salvageItems.length} (${tr("ብዛት", "Qty")}: ${totalSalvageQty})`,
        fillArgb: PALETTE.amberSoft,
        textArgb: PALETTE.amberPrimary,
      },
      {
        label: `${tr("ቅሪት ያላቸው ሪፖርቶች", "Reports with Salvage")}: ${data.summary.reportsWithSalvage} / ${data.summary.totalReports}`,
        fillArgb: PALETTE.greenSoft,
        textArgb: PALETTE.greenText,
      },
      {
        label: `${tr("የመመለስ ምጣኔ", "Recovery Rate")}: ${salvageRate}% (${data.summary.totalSalvageItems}/${data.summary.totalReplaceItems})`,
        fillArgb: PALETTE.blueSoft,
        textArgb: PALETTE.bluePrimary,
      },
      {
        label: `${tr("ቅርንጫፎች / ሰርቬየሮች", "Branches / Surveyors")}: ${data.summary.uniqueBranches} / ${data.summary.uniqueSurveyors}`,
        fillArgb: PALETTE.tealSoft,
        textArgb: PALETTE.tealPrimary,
      },
    ];

    const headerRowNum = applyCorporateHeader(wb, ws, {
      title: tr(
        "ለኩባንያ የሚመለሱ የቅሪት (Salvage) እቃዎች ዝርዝር ሪፖርት",
        "Detailed Salvage & Company-Recovery Parts Report",
      ),
      subtitle: tr(
        "የቅሪት እቃዎች መቆጣጠሪያ — የእቃ ስም፣ ሪፖርት ቁጥር፣ ሰርቬየር እና የተሽከርካሪ ዝርዝር",
        "Salvage Recovery Register · Part Names, Report Numbers, Surveyors & Vehicle Details",
      ),
      accentColor: PALETTE.amberPrimary,
      colCount: cols.length,
      meta,
      kpis: salvageKpis,
    });

    const headerRow = ws.getRow(headerRowNum);
    headerRow.height = 26;
    cols.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.white } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.amberPrimary } };
      cell.alignment = { horizontal: col.align, vertical: "middle", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FF78350F" } },
        bottom: { style: "medium", color: { argb: "FF78350F" } },
        left: { style: "thin", color: { argb: "FF78350F" } },
        right: { style: "thin", color: { argb: "FF78350F" } },
      };
    });

    ws.autoFilter = {
      from: { row: headerRowNum, column: 1 },
      to: { row: headerRowNum, column: cols.length },
    };

    if (data.salvageItems.length === 0) {
      const emptyRow = ws.getRow(headerRowNum + 1);
      emptyRow.height = 28;
      ws.mergeCells(headerRowNum + 1, 1, headerRowNum + 1, cols.length);
      const cell = emptyRow.getCell(1);
      cell.value = tr(
        "በተመረጡት ሪፖርቶች ውስጥ ለኩባንያ የሚመለስ ቅሪት እቃ አልተመዘገበም።",
        "No salvage / company-recovery items recorded for the matched finalized reports.",
      );
      cell.font = { name: FONT_NAME, size: 10, italic: true, color: { argb: PALETTE.slate500 } };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    } else {
      data.salvageItems.forEach((s, idx) => {
        const rowNum = headerRowNum + 1 + idx;
        const row = ws.getRow(rowNum);
        const zebraBg = idx % 2 === 1 ? PALETTE.amberRowTint : PALETTE.white;

        const values: Array<string | number> = [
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
        ];

        row.height = s.remark && s.remark.length > 35 ? 30 : 21;

        values.forEach((val, cIdx) => {
          const cell = row.getCell(cIdx + 1);
          cell.value = val;
          cell.alignment = { horizontal: cols[cIdx]!.align, vertical: "middle", wrapText: true };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebraBg } };
          cell.border = {
            top: THIN_BORDER,
            bottom: THIN_BORDER,
            left: THIN_BORDER,
            right: THIN_BORDER,
          };

          if (cIdx === 0) {
            cell.font = { name: FONT_NAME, size: 9.5, color: { argb: PALETTE.slate500 } };
          } else if (cIdx === 1 || cIdx === 2) {
            cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
          } else if (cIdx === 4) {
            cell.font = {
              name: FONT_NAME,
              size: 9.5,
              bold: true,
              color: { argb: s.condition === "new" ? PALETTE.greenText : PALETTE.slate600 },
            };
          } else if (cIdx === 5) {
            cell.font = {
              name: FONT_NAME,
              size: 9.5,
              bold: s.origin === "genuine",
              color: { argb: s.origin === "genuine" ? PALETTE.bluePrimary : PALETTE.slate600 },
            };
          } else if (cIdx === 6) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.amberSoft } };
            cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.amberPrimary } };
          } else if (cIdx === 8) {
            cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.bluePrimary } };
          } else if (cIdx === 14) {
            cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: PALETTE.navyDark } };
          } else {
            cell.font = { name: FONT_NAME, size: 9.5, color: { argb: PALETTE.navyDark } };
          }
        });
      });

      // Totals Row
      const totalRowNum = headerRowNum + 1 + data.salvageItems.length;
      const totalRow = ws.getRow(totalRowNum);
      totalRow.height = 24;
      for (let c = 1; c <= cols.length; c++) {
        const cell = totalRow.getCell(c);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.totalAmberBg } };
        cell.border = {
          top: { style: "thin", color: { argb: PALETTE.amberPrimary } },
          bottom: { style: "double", color: { argb: PALETTE.amberPrimary } },
          left: THIN_BORDER,
          right: THIN_BORDER,
        };
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
        cell.alignment = { horizontal: cols[c - 1]!.align, vertical: "middle" };
      }
      totalRow.getCell(2).value = `${tr("ጠቅላላ የቅሪት እቃዎች", "TOTAL SALVAGE ITEMS")} (${data.salvageItems.length})`;
      totalRow.getCell(7).value = totalSalvageQty;
      totalRow.getCell(7).font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: PALETTE.amberPrimary } };
    }

    setAutoColWidths(ws, cols, headerRowNum);
  }

  // =========================================================================
  // SHEET 3: Executive Summary & Analytics
  // =========================================================================
  if (includeSummarySheet) {
    const ws = wb.addWorksheet("Summary & Analytics", {
      properties: { tabColor: { argb: PALETTE.tealPrimary } },
    });

    const summaryCols = [
      { min: 28, max: 36, align: "left" as const },
      { min: 14, max: 18, align: "right" as const, numFmt: "#,##0" },
      { min: 14, max: 18, align: "right" as const, numFmt: "#,##0" },
      { min: 14, max: 18, align: "right" as const, numFmt: "#,##0" },
      { min: 14, max: 18, align: "right" as const, numFmt: "#,##0" },
      { min: 14, max: 22, align: "center" as const },
    ];

    let curRow = applyCorporateHeader(wb, ws, {
      title: tr(
        "የቅርንጫፍ እና የሰርቬየር አፈጻጸም ማጠቃለያ ሪፖርት",
        "Executive Branch & Surveyor Analytics Summary",
      ),
      subtitle: tr(
        "የአፈጻጸም መለኪያዎች፣ የቅርንጫፍ ስርጭት እና የሰርቬየሮች እንቅስቃሴ",
        "Management Overview · Key Performance Indicators, Branch & Surveyor Breakdown",
      ),
      accentColor: PALETTE.tealPrimary,
      colCount: 6,
      meta,
      kpis: defaultKpis,
    });

    // Helper for section sub-tables
    const renderTableHeader = (
      headers: string[],
      fillArgb: string,
      alignments: Array<"left" | "center" | "right">,
    ) => {
      const r = ws.getRow(curRow++);
      r.height = 24;
      headers.forEach((h, idx) => {
        const cell = r.getCell(idx + 1);
        cell.value = h;
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.white } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fillArgb } };
        cell.alignment = { horizontal: alignments[idx] ?? "left", vertical: "middle" };
        cell.border = { top: HEADER_BORDER, bottom: HEADER_BORDER, left: THIN_BORDER, right: THIN_BORDER };
      });
    };

    // Section A: Executive Key Metrics
    renderTableHeader(
      [
        tr("ዋና መለኪያዎች", "Key Performance Metric"),
        tr("ብዛት / እሴት", "Value"),
        tr("ዝርዝር ማብራሪያ", "Breakdown Notes"),
        "",
        "",
        "",
      ],
      PALETTE.tealPrimary,
      ["left", "right", "left", "left", "left", "left"],
    );
    ws.mergeCells(curRow - 1, 3, curRow - 1, 6);

    const kpiRows: Array<[string, string | number, string, string]> = [
      [
        tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports"),
        data.summary.totalReports,
        `${tr("ሙሉ ኢንሹራንስ", "Comprehensive")}: ${data.summary.comprehensiveCount}   ·   ${tr("ሦስተኛ ወገን", "Third Party")}: ${data.summary.thirdPartyCount}`,
        PALETTE.greenText,
      ],
      [
        tr("ጠቅላላ መተኪያ እቃዎች", "Total Replace Parts"),
        data.summary.totalReplaceItems,
        `${tr("አዲስ", "New")}: ${data.summary.newPartsCount} · ${tr("ያገለገለ", "Used")}: ${data.summary.usedPartsCount}   |   ${tr("ኦሪጅናል", "Genuine")}: ${data.summary.genuinePartsCount} · ${tr("ሎካል", "Local")}: ${data.summary.localPartsCount}`,
        PALETTE.redText,
      ],
      [
        tr("ጠቅላላ ጥገና እቃዎች", "Total Repair Parts"),
        data.summary.totalRepairItems,
        `${tr("አማካይ በአንድ ሪፖርት", "Avg per report")}: ${data.summary.totalReports > 0 ? (data.summary.totalRepairItems / data.summary.totalReports).toFixed(1) : "0"}`,
        PALETTE.bluePrimary,
      ],
      [
        tr("ጠቅላላ ቅሪት (Salvage) እቃዎች", "Salvage Recovery Items"),
        data.summary.totalSalvageItems,
        `${data.summary.reportsWithSalvage} ${tr("ሪፖርቶች", "reports")} (${salvageRate}% ${tr("ከመተኪያ እቃዎች", "of replace parts")})`,
        PALETTE.amberPrimary,
      ],
      [
        tr("ንቁ ቅርንጫፎች / ሰርቬየሮች", "Active Branches / Surveyors"),
        `${data.summary.uniqueBranches} / ${data.summary.uniqueSurveyors}`,
        tr("በተመረጠው ጊዜ ውስጥ ሪፖርት የላኩ", "Contributing within selected scope"),
        PALETTE.navyDark,
      ],
    ];

    kpiRows.forEach(([metric, val, note, color], idx) => {
      const r = ws.getRow(curRow++);
      r.height = 21;
      ws.mergeCells(r.number, 3, r.number, 6);
      const zebra = idx % 2 === 1 ? PALETTE.zebraTeal : PALETTE.white;

      const mCell = r.getCell(1);
      mCell.value = metric;
      mCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
      mCell.alignment = { horizontal: "left", vertical: "middle" };

      const vCell = r.getCell(2);
      vCell.value = val;
      vCell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: color } };
      vCell.alignment = { horizontal: "right", vertical: "middle" };

      const nCell = r.getCell(3);
      nCell.value = note;
      nCell.font = { name: FONT_NAME, size: 9.5, color: { argb: PALETTE.slate600 } };
      nCell.alignment = { horizontal: "left", vertical: "middle" };

      for (let c = 1; c <= 6; c++) {
        const cell = r.getCell(c);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
        cell.border = { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER };
      }
    });

    curRow++; // spacer

    // Section B: Branch Breakdown
    if (data.summary.branchBreakdown.length > 0) {
      renderTableHeader(
        [
          tr("ቅርንጫፍ", "Branch Breakdown"),
          tr("ሪፖርቶች", "Reports"),
          tr("መተኪያ", "Replace"),
          tr("ጥገና", "Repair"),
          tr("ቅሪት (Salvage)", "Salvage"),
          tr("ድርሻ %", "Share %"),
        ],
        PALETTE.bluePrimary,
        ["left", "right", "right", "right", "right", "center"],
      );

      data.summary.branchBreakdown.forEach((b, idx) => {
        const r = ws.getRow(curRow++);
        r.height = 20;
        const zebra = idx % 2 === 1 ? PALETTE.zebraBlue : PALETTE.white;
        const share =
          data.summary.totalReports > 0
            ? `${Math.round((b.reports / data.summary.totalReports) * 100)}%`
            : "0%";
        const rowVals: Array<string | number> = [
          isAm ? b.labelAm : b.labelEn,
          b.reports,
          b.replaceItems,
          b.repairItems,
          b.salvageItems,
          share,
        ];
        const aligns: Array<"left" | "right" | "center"> = ["left", "right", "right", "right", "right", "center"];
        const colors = [PALETTE.navyDark, PALETTE.navyDark, PALETTE.redText, PALETTE.bluePrimary, PALETTE.amberPrimary, PALETTE.slate600];

        rowVals.forEach((v, cIdx) => {
          const cell = r.getCell(cIdx + 1);
          cell.value = v;
          cell.alignment = { horizontal: aligns[cIdx], vertical: "middle" };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
          cell.font = {
            name: FONT_NAME,
            size: 9.5,
            bold: cIdx === 0 || cIdx === 1 || (cIdx === 4 && b.salvageItems > 0),
            color: { argb: colors[cIdx] },
          };
          cell.border = { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER };
        });
      });

      const bTotal = ws.getRow(curRow++);
      bTotal.height = 22;
      const bVals: Array<string | number> = [
        tr("ጠቅላላ", "TOTAL"),
        data.summary.totalReports,
        data.summary.totalReplaceItems,
        data.summary.totalRepairItems,
        data.summary.totalSalvageItems,
        "100%",
      ];
      const bAligns: Array<"left" | "right" | "center"> = ["left", "right", "right", "right", "right", "center"];
      bVals.forEach((v, idx) => {
        const cell = bTotal.getCell(idx + 1);
        cell.value = v;
        cell.alignment = { horizontal: bAligns[idx], vertical: "middle" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.totalBg } };
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
        cell.border = {
          top: HEADER_BORDER,
          bottom: { style: "double", color: { argb: PALETTE.navyDark } },
          left: THIN_BORDER,
          right: THIN_BORDER,
        };
      });

      curRow++; // spacer
    }

    // Section C: Surveyor Activity Breakdown
    if (data.summary.surveyorBreakdown.length > 0) {
      renderTableHeader(
        [
          tr("ሰርቬየር", "Surveyor Activity Breakdown"),
          tr("ሪፖርቶች", "Reports"),
          tr("መተኪያ", "Replace"),
          tr("ጥገና", "Repair"),
          tr("ቅሪት (Salvage)", "Salvage"),
          tr("ድርሻ %", "Share %"),
        ],
        PALETTE.tealPrimary,
        ["left", "right", "right", "right", "right", "center"],
      );

      data.summary.surveyorBreakdown.forEach((s, idx) => {
        const r = ws.getRow(curRow++);
        r.height = 20;
        const zebra = idx % 2 === 1 ? PALETTE.zebraTeal : PALETTE.white;
        const share =
          data.summary.totalReports > 0
            ? `${Math.round((s.reports / data.summary.totalReports) * 100)}%`
            : "0%";
        const rowVals: Array<string | number> = [
          s.labelEn,
          s.reports,
          s.replaceItems,
          s.repairItems,
          s.salvageItems,
          share,
        ];
        const aligns: Array<"left" | "right" | "center"> = ["left", "right", "right", "right", "right", "center"];
        const colors = [PALETTE.navyDark, PALETTE.navyDark, PALETTE.redText, PALETTE.bluePrimary, PALETTE.amberPrimary, PALETTE.slate600];

        rowVals.forEach((v, cIdx) => {
          const cell = r.getCell(cIdx + 1);
          cell.value = v;
          cell.alignment = { horizontal: aligns[cIdx], vertical: "middle" };
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
          cell.font = {
            name: FONT_NAME,
            size: 9.5,
            bold: cIdx === 0 || cIdx === 1 || (cIdx === 4 && s.salvageItems > 0),
            color: { argb: colors[cIdx] },
          };
          cell.border = { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER };
        });
      });

      const sTotal = ws.getRow(curRow++);
      sTotal.height = 22;
      const sVals: Array<string | number> = [
        tr("ጠቅላላ", "TOTAL"),
        data.summary.totalReports,
        data.summary.totalReplaceItems,
        data.summary.totalRepairItems,
        data.summary.totalSalvageItems,
        "100%",
      ];
      const sAligns: Array<"left" | "right" | "center"> = ["left", "right", "right", "right", "right", "center"];
      sVals.forEach((v, idx) => {
        const cell = sTotal.getCell(idx + 1);
        cell.value = v;
        cell.alignment = { horizontal: sAligns[idx], vertical: "middle" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.totalBg } };
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: PALETTE.navyDark } };
        cell.border = {
          top: HEADER_BORDER,
          bottom: { style: "double", color: { argb: PALETTE.navyDark } },
          left: THIN_BORDER,
          right: THIN_BORDER,
        };
      });
    }

    // Set polished Summary column widths
    summaryCols.forEach((cfg, idx) => {
      const col = ws.getColumn(idx + 1);
      col.width = cfg.min;
      if (cfg.numFmt) col.numFmt = cfg.numFmt;
    });
    ws.getColumn(1).width = 34;
    ws.getColumn(3).width = 22;
    ws.getColumn(6).width = 22;
  }

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf);
}
