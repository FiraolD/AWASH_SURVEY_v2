import type { ReportItem } from "~db/schema";

/**
 * Exact stamp specification derived from the approved Awash Insurance report format
 * (45mm x 45mm, bottom-right, rotated -12deg, 85% opacity) applied across all pages
 * of finalized multi-page and single-page reports.
 */
export const REPORT_STAMP_SPEC = {
  widthMm: 45,
  heightMm: 45,
  bottomMm: 25,
  rightMm: 15,
  rotateDeg: -12,
  opacity: 0.85,
} as const;

export interface PairedReportRow {
  /** 1-based serial number for display. */
  serial: number;
  replace?: ReportItem;
  repair?: ReportItem;
}

export interface PrintPageSlice {
  pageIndex: number;
  rows: PairedReportRow[];
  isFirst: boolean;
  isLast: boolean;
}

/**
 * Pairs "replace" and "repair" items row-by-row for the dual-column report table.
 * Always yields at least 1 empty row so an empty draft still renders a valid grid.
 */
export function pairReportItems(items: ReportItem[]): {
  replaces: ReportItem[];
  repairs: ReportItem[];
  rows: PairedReportRow[];
  recoveryNumbers: string;
} {
  const replaces = items.filter((i) => i.action === "replace");
  const repairs = items.filter((i) => i.action === "repair");
  const totalRows = Math.max(1, replaces.length, repairs.length);

  const rows: PairedReportRow[] = Array.from({ length: totalRows }, (_, i) => ({
    serial: i + 1,
    replace: replaces[i],
    repair: repairs[i],
  }));

  const recoveryNumbers = replaces
    .map((x, i) => (x.isRecovery ? i + 1 : null))
    .filter((n): n is number => n !== null)
    .join(", ");

  return { replaces, repairs, rows, recoveryNumbers };
}

export function formatItemConditionMeta(item: ReportItem | undefined): string {
  if (!item) return "";
  const parts: string[] = [];

  if (item.condition === "new") parts.push("አዲስ / New");
  else if (item.condition === "used") parts.push("ያገለገለ / Used");

  if (item.origin === "genuine") parts.push("ኦሪጅናል / Genuine");
  else if (item.origin === "local") parts.push("ሎካል / Local");

  return parts.join(" · ");
}

function estimateSideHeightMm(
  item: ReportItem | undefined,
  includeRecoveryBadge: boolean,
): number {
  if (!item) return 6.65;

  // Each item cell in A4 dual-column PrintSheet is ~82mm wide (~232pt).
  // Ethiopic characters at 9.2pt average ~7.4pt; bold English at 8.1pt averages ~4.5pt.
  const amLen = (item.names?.am ?? "").trim().length;
  const enLen = (item.names?.en ?? "").trim().length;
  const qtyWidth = item.quantity > 1 ? 20 : 0;
  const nameWidthPt = amLen * 7.4 + (enLen > 0 ? enLen * 4.5 + 10 : 0) + qtyWidth;
  const nameLines = Math.max(1, Math.ceil(nameWidthPt / 218));
  const nameHeightMm = nameLines * 4.25;

  const meta = formatItemConditionMeta(item);
  const recoveryText =
    includeRecoveryBadge && item.isRecovery ? "Salvage Recovery" : "";
  const remark = (item.remark ?? "").trim();

  const subParts = [meta, recoveryText, remark].filter(Boolean);
  let subHeightMm = 0;
  if (subParts.length > 0) {
    const joined = subParts.join(" · ");
    // 6.7pt text inside ~82mm fits ~52 characters comfortably before wrapping.
    const subLines = Math.max(1, Math.ceil(joined.length / 52));
    subHeightMm = 0.6 + subLines * 3.1;
  }

  // 1.6mm vertical cell padding + 0.3mm divider border.
  return Math.max(6.65, nameHeightMm + subHeightMm + 2.0);
}

/**
 * Conservatively estimates the rendered height (in mm) of a paired table row
 * in PrintSheet so tall bilingual rows and multi-line remarks never overflow
 * or clip on A4 pages.
 */
export function estimatePrintRowHeightMm(row: PairedReportRow): number {
  const replaceH = estimateSideHeightMm(row.replace, true);
  const repairH = estimateSideHeightMm(row.repair, false);
  return Math.max(replaceH, repairH);
}

// A4 usable height in PrintSheet: 296mm - 9mm top - 8mm bottom = 279mm.
const FIRST_PAGE_OVERHEAD_MM = 74; // Corporate header + metadata grid + summary bar + table thead + margins
const CONTINUATION_PAGE_OVERHEAD_MM = 22; // Compact continuation header + table thead + margins
const PAGE_FOOTER_MM = 7; // Multi-page footer line
const NOTES_BLOCK_MM = 44; // Official clauses box
const VERIFY_BLOCK_MM = 18; // QR verification footer

const USABLE_PAGE_HEIGHT_MM = 279;

/**
 * Splits paired report rows into A4 PrintSheet pages using dynamic row-height
 * estimation instead of a fixed 22-row cutoff.
 */
export function paginatePrintRows(
  rows: PairedReportRow[],
  options: { hasVerification: boolean; hasNotes?: boolean },
): PrintPageSlice[] {
  const safeRows = rows.length > 0 ? rows : [{ serial: 1 }];
  const rowHeights = safeRows.map((r) => estimatePrintRowHeightMm(r));

  const lastPageExtraMm =
    (options.hasNotes !== false ? NOTES_BLOCK_MM : 0) +
    (options.hasVerification ? VERIFY_BLOCK_MM : 0);

  const firstPageMaxBodyMm = USABLE_PAGE_HEIGHT_MM - FIRST_PAGE_OVERHEAD_MM - PAGE_FOOTER_MM;
  const contPageMaxBodyMm = USABLE_PAGE_HEIGHT_MM - CONTINUATION_PAGE_OVERHEAD_MM - PAGE_FOOTER_MM;

  const chunks: PairedReportRow[][] = [];
  let cursor = 0;

  while (cursor < safeRows.length) {
    const isFirst = chunks.length === 0;
    const budget = isFirst ? firstPageMaxBodyMm : contPageMaxBodyMm;
    const current: PairedReportRow[] = [];
    let used = 0;

    while (cursor < safeRows.length) {
      const h = rowHeights[cursor]!;
      if (current.length > 0 && used + h > budget) {
        break;
      }
      current.push(safeRows[cursor]!);
      used += h;
      cursor++;
    }

    chunks.push(current);
  }

  // Ensure the final page also has room for Notes + QR without clipping.
  const lastChunkIdx = chunks.length - 1;
  const lastBudget =
    (lastChunkIdx === 0 ? firstPageMaxBodyMm : contPageMaxBodyMm) -
    lastPageExtraMm;

  const lastChunk = chunks[lastChunkIdx]!;
  let lastUsed = lastChunk.reduce(
    (sum, r) => sum + estimatePrintRowHeightMm(r),
    0,
  );

  if (lastUsed > Math.max(20, lastBudget)) {
    // Move rows from the end of the last chunk onto a new final page until
    // both pages stay within budget (always keeping >= 1 row on the earlier page
    // when possible so no blank-table page is emitted).
    const spillover: PairedReportRow[] = [];
    while (lastChunk.length > 1 && lastUsed > Math.max(20, lastBudget)) {
      const moved = lastChunk.pop()!;
      spillover.unshift(moved);
      lastUsed -= estimatePrintRowHeightMm(moved);
    }
    if (spillover.length > 0) {
      chunks.push(spillover);
    }
  }

  return chunks.map((chunkRows, idx) => ({
    pageIndex: idx,
    rows: chunkRows,
    isFirst: idx === 0,
    isLast: idx === chunks.length - 1,
  }));
}
