import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
  Image,
} from "@react-pdf/renderer";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  ExportFilters,
  ExportReportType,
  ExportResult,
} from "@/server/queries/reports";

const FONT_REGULAR = join(
  process.cwd(),
  "public",
  "fonts",
  "NotoSansEthiopic-Regular.ttf",
);
const FONT_BOLD = join(
  process.cwd(),
  "public",
  "fonts",
  "NotoSansEthiopic-Bold.ttf",
);

const FONT_KEY = "__awash_ethiopic_font_registered__";
if (!(globalThis as any)[FONT_KEY] && existsSync(FONT_REGULAR)) {
  Font.register({
    family: "Ethiopic",
    fonts: [
      { src: FONT_REGULAR, fontWeight: 400 },
      ...(existsSync(FONT_BOLD)
        ? [{ src: FONT_BOLD, fontWeight: 700 as const }]
        : []),
    ],
  });
  (globalThis as any)[FONT_KEY] = true;
}

const LOGO_KEY = "__awash_logo_data_url__";
function loadLogo(): string | null {
  if ((globalThis as any)[LOGO_KEY] !== undefined) {
    return (globalThis as any)[LOGO_KEY];
  }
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
      const url = `data:${isPng ? "image/png" : "image/jpeg"};base64,${buf.toString("base64")}`;
      (globalThis as any)[LOGO_KEY] = url;
      return url;
    } catch {
      // ignore
    }
  }
  (globalThis as any)[LOGO_KEY] = null;
  return null;
}

const LOGO_DATA_URL = loadLogo();

const styles = StyleSheet.create({
  page: {
    fontFamily: "Ethiopic",
    fontSize: 8,
    paddingTop: 20,
    paddingBottom: 32,
    paddingHorizontal: 22,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  // Corporate 3-Zone Header
  corpHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 2,
    borderBottomColor: "#233e90",
    paddingBottom: 9,
    marginBottom: 8,
  },
  headerLeft: {
    width: "24%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logo: {
    width: 44,
    height: 44,
    objectFit: "contain",
  },
  deptBadge: {
    borderLeftWidth: 1.5,
    borderLeftColor: "#cbd5e1",
    paddingLeft: 7,
  },
  deptTitle: {
    fontSize: 7.4,
    fontWeight: 700,
    color: "#233e90",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  deptSub: {
    fontSize: 6.4,
    color: "#64748b",
    marginTop: 1.5,
  },
  headerCenter: {
    width: "50%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  companyName: {
    fontSize: 13.5,
    fontWeight: 700,
    color: "#0f172a",
    textAlign: "center",
  },
  reportTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    textAlign: "center",
    marginTop: 2,
  },
  reportSub: {
    fontSize: 7.2,
    color: "#475569",
    textAlign: "center",
    marginTop: 1.5,
  },
  headerRight: {
    width: "26%",
    alignItems: "flex-end",
    justifyContent: "center",
  },
  metaCard: {
    width: "100%",
    backgroundColor: "#f8fafc",
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 3,
    paddingVertical: 4.5,
    paddingHorizontal: 8,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 1.5,
  },
  metaRowLast: {
    marginBottom: 0,
  },
  metaKey: {
    width: 36,
    fontSize: 7.1,
    fontWeight: 700,
    color: "#475569",
    textAlign: "left",
  },
  metaColon: {
    width: 8,
    fontSize: 7.1,
    color: "#64748b",
    textAlign: "center",
  },
  metaVal: {
    flex: 1,
    fontSize: 7.1,
    color: "#0f172a",
    fontWeight: 700,
  },

  // Filter Scope Strip
  filterStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#eef4fc",
    borderWidth: 0.75,
    borderColor: "#b8ccf0",
    borderLeftWidth: 3,
    borderLeftColor: "#233e90",
    borderRadius: 3,
    paddingVertical: 4.5,
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  filterLead: {
    fontSize: 7.2,
    fontWeight: 700,
    color: "#233e90",
  },
  filterTag: {
    fontSize: 7.2,
    color: "#334155",
  },
  filterBold: {
    fontWeight: 700,
    color: "#0f172a",
  },

  // 4-Card Color-Coded KPI Strip
  kpiGrid: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 9,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderLeftWidth: 3.5,
    borderRadius: 3,
    paddingVertical: 6,
    paddingHorizontal: 9,
  },
  kpiGreen: {
    backgroundColor: "#f0fdf4",
    borderLeftColor: "#15803d",
    borderColor: "#bbf7d0",
  },
  kpiRed: {
    backgroundColor: "#fef2f2",
    borderLeftColor: "#dc2626",
    borderColor: "#fecaca",
  },
  kpiBlue: {
    backgroundColor: "#eef4fc",
    borderLeftColor: "#233e90",
    borderColor: "#b8ccf0",
  },
  kpiAmber: {
    backgroundColor: "#fffbeb",
    borderLeftColor: "#b45309",
    borderColor: "#fde68a",
  },
  kpiTeal: {
    backgroundColor: "#e6f7fc",
    borderLeftColor: "#1965aa",
    borderColor: "#8adbf0",
  },
  kpiLabel: {
    fontSize: 6.7,
    fontWeight: 700,
    color: "#475569",
    textTransform: "uppercase",
  },
  kpiVal: {
    fontSize: 13.5,
    fontWeight: 700,
    marginTop: 1.5,
  },
  kpiSub: {
    fontSize: 6.6,
    color: "#475569",
    marginTop: 1.5,
  },

  // Section Banner Headings
  sectionBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderLeftWidth: 3.5,
    borderBottomWidth: 0.75,
    borderBottomColor: "#cbd5e1",
    paddingVertical: 4,
    paddingHorizontal: 8,
    marginTop: 9,
    marginBottom: 5,
  },
  sectionHeading: {
    fontSize: 9.5,
    fontWeight: 700,
  },
  sectionPill: {
    fontSize: 7,
    fontWeight: 700,
    color: "#334155",
    backgroundColor: "#e2e8f0",
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 3,
  },

  // Tables
  table: {
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 2,
  },
  theadBlue: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#233e90",
    borderBottomWidth: 1,
    borderBottomColor: "#05379a",
  },
  theadAmber: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#92400e",
    borderBottomWidth: 1,
    borderBottomColor: "#78350f",
  },
  theadTeal: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1965aa",
    borderBottomWidth: 1,
    borderBottomColor: "#0d87bc",
  },
  tr: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 0.6,
    borderBottomColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  trAlt: {
    backgroundColor: "#f8fafc",
  },
  trSalvageAlt: {
    backgroundColor: "#fffbeb",
  },
  trTealAlt: {
    backgroundColor: "#e6f7fc",
  },
  tfoot: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#e2e8f0",
    borderTopWidth: 1,
    borderTopColor: "#94a3b8",
  },
  tfootAmber: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fef3c7",
    borderTopWidth: 1,
    borderTopColor: "#b45309",
  },
  thLight: {
    paddingVertical: 5,
    paddingHorizontal: 4,
    fontSize: 6.9,
    fontWeight: 700,
    color: "#ffffff",
  },
  td: {
    paddingVertical: 4.5,
    paddingHorizontal: 4,
    fontSize: 7.1,
    color: "#0f172a",
  },
  tdSub: {
    fontSize: 6.3,
    color: "#475569",
    marginTop: 1,
  },
  tdBold: {
    fontWeight: 700,
    color: "#0f172a",
  },
  tdBlueBold: {
    fontWeight: 700,
    color: "#233e90",
  },
  tdMut: {
    color: "#64748b",
  },

  // Coverage & Condition Pill Boxes inside table cells
  badgeWrapCenter: {
    alignItems: "center",
    justifyContent: "center",
  },
  covPillComp: {
    backgroundColor: "#e6f7fc",
    color: "#1965aa",
    fontSize: 6.5,
    fontWeight: 700,
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderRadius: 2.5,
    textAlign: "center",
  },
  covPillThird: {
    backgroundColor: "#f1f5f9",
    color: "#475569",
    fontSize: 6.5,
    fontWeight: 700,
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderRadius: 2.5,
    textAlign: "center",
  },
  slvQtyCell: {
    backgroundColor: "#fef3c7",
    borderRadius: 2,
    paddingVertical: 2,
    paddingHorizontal: 4,
    textAlign: "right",
    color: "#92400e",
    fontWeight: 700,
  },

  // Main Reports table column widths (sum = 100%)
  colIdx: { width: "3.5%", textAlign: "right" },
  colNo: { width: "12.5%", textAlign: "left" },
  colDate: { width: "8%", textAlign: "center" },
  colBranch: { width: "8.5%", textAlign: "center" },
  colCov: { width: "9%", textAlign: "center" },
  colVeh: { width: "20.5%", textAlign: "left" },
  colChassis: { width: "13.5%", textAlign: "left" },
  colSurv: { width: "12.5%", textAlign: "left" },
  colRpl: { width: "4%", textAlign: "right" },
  colRpr: { width: "4%", textAlign: "right" },
  colSlv: { width: "4%", textAlign: "right" },

  // Salvage Detailed table column widths (sum = 100%)
  sIdx: { width: "3.5%", textAlign: "right" },
  sPart: { width: "21%", textAlign: "left" },
  sPos: { width: "4.5%", textAlign: "center" },
  sSpec: { width: "11%", textAlign: "center" },
  sQty: { width: "4.5%", textAlign: "right" },
  sReport: { width: "12.5%", textAlign: "left" },
  sVeh: { width: "20%", textAlign: "left" },
  sSurveyor: { width: "13%", textAlign: "left" },
  sRemark: { width: "10%", textAlign: "left" },

  // Summary breakdown grid
  summaryTwoCol: {
    flexDirection: "row",
    gap: 10,
  },
  summaryColHalf: {
    flex: 1,
  },

  emptyBox: {
    padding: 16,
    textAlign: "center",
    color: "#64748b",
    fontSize: 8,
  },

  // Fixed footer
  footer: {
    position: "absolute",
    bottom: 11,
    left: 22,
    right: 22,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 0.75,
    borderTopColor: "#cbd5e1",
    paddingTop: 4.5,
    fontSize: 6.9,
    color: "#64748b",
  },
});

export function FinalizedReportsExportPdf({
  data,
  filters,
  locale,
  exportedBy,
  exportedAt,
  exportedDate,
  exportedTime,
  filterLabels,
}: {
  data: ExportResult;
  filters: ExportFilters;
  locale: "en" | "am";
  exportedBy: string;
  exportedAt: string;
  exportedDate: string;
  exportedTime: string;
  filterLabels: Array<{ label: string; value: string }>;
}) {
  const isAm = locale === "am";
  const tr = (am: string, en: string) => (isAm ? am : en);
  const rawType = filters.exportType ?? "reports_register";
  const exportType: ExportReportType =
    rawType === "salvage_detail" ||
    rawType === "executive_summary" ||
    rawType === "consolidated"
      ? rawType
      : "reports_register";

  const showSummaryTables =
    exportType === "executive_summary" || exportType === "consolidated";
  const showReportsTable =
    exportType === "reports_register" || exportType === "consolidated";
  const showSalvageTable =
    exportType === "salvage_detail" || exportType === "consolidated";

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

  const reportTitles: Record<
    ExportReportType,
    { title: string; sub: string; accent: string }
  > = {
    reports_register: {
      title: tr(
        "የተጠናቀቁ የተሽከርካሪ ጉዳት ዳሰሳ ሪፖርቶች መዝገብ",
        "Finalized Motor Damage Survey Reports Register",
      ),
      sub: tr(
        "የካሳ እና የቴክኒክ ምርመራ የስራ ክፍል — የተጠናቀቁ ሪፖርቶች ዝርዝር",
        "Motor Claims & Technical Assessment · Finalized Survey Reports",
      ),
      accent: "#233e90",
    },
    salvage_detail: {
      title: tr(
        "ለኩባንያ የሚመለሱ የቅሪት (Salvage) እቃዎች ዝርዝር ሪፖርት",
        "Detailed Salvage & Company-Recovery Items Report",
      ),
      sub: tr(
        "የቅሪት እቃዎች መቆጣጠሪያ — የእቃ ስም፣ ሪፖርት ቁጥር እና ሰርቬየር ዝርዝር",
        "Salvage Recovery Register · Part Names, Report Numbers & Surveyors",
      ),
      accent: "#92400e",
    },
    executive_summary: {
      title: tr(
        "የቅርንጫፍ እና የሰርቬየር አፈጻጸም ማጠቃለያ ሪፖርት",
        "Executive Branch & Surveyor Analytics Summary",
      ),
      sub: tr(
        "በቅርንጫፍ እና በሰርቬየር የተጠናቀቁ ሪፖርቶች ትንተና",
        "Management Overview · Branch & Surveyor Performance Breakdown",
      ),
      accent: "#1965aa",
    },
    consolidated: {
      title: tr(
        "የተጠናቀቁ የተሽከርካሪ ጉዳት ዳሰሳ እና ቅሪት (Salvage) ሪፖርት",
        "Consolidated Motor Survey, Salvage & Analytics Report",
      ),
      sub: tr(
        "የካሳ እና የቴክኒክ ምርመራ የስራ ክፍል — የተቀናጀ ሪፖርት",
        "Motor Claims & Technical Assessment · Consolidated Package",
      ),
      accent: "#233e90",
    },
  };

  const activeTitle = reportTitles[exportType];

  return (
    <Document
      title={`Awash Insurance S.C. · ${activeTitle.title}`}
      author="Awash Insurance S.C."
    >
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Corporate Institutional Header (fixed across all pages) */}
        <View
          style={[styles.corpHeader, { borderBottomColor: activeTitle.accent }]}
          fixed
        >
          <View style={styles.headerLeft}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {LOGO_DATA_URL && <Image src={LOGO_DATA_URL} style={styles.logo} />}
            <View style={styles.deptBadge}>
              <Text style={[styles.deptTitle, { color: activeTitle.accent }]}>
                {tr("የካሳ እና የቴክኒክ ምርመራ", "Motor Claims & Survey")}
              </Text>
              <Text style={styles.deptSub}>
                {tr("ይፋዊ የስርዓት ሪፖርት", "Official System Report")}
              </Text>
            </View>
          </View>

          <View style={styles.headerCenter}>
            <Text style={styles.companyName}>
              {tr("አዋሽ ኢንሹራንስ አ.ማ. · Awash Insurance S.C.", "Awash Insurance S.C.")}
            </Text>
            <Text style={[styles.reportTitle, { color: activeTitle.accent }]}>
              {activeTitle.title}
            </Text>
            <Text style={styles.reportSub}>{activeTitle.sub}</Text>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.metaCard}>
              <View style={styles.metaRow}>
                <Text style={styles.metaKey}>{tr("ተጠቃሚ", "User")}</Text>
                <Text style={styles.metaColon}>:</Text>
                <Text style={styles.metaVal}>{exportedBy}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaKey}>{tr("ቀን", "Date")}</Text>
                <Text style={styles.metaColon}>:</Text>
                <Text style={styles.metaVal}>{exportedDate}</Text>
              </View>
              <View style={[styles.metaRow, styles.metaRowLast]}>
                <Text style={styles.metaKey}>{tr("ሰዓት", "Time")}</Text>
                <Text style={styles.metaColon}>:</Text>
                <Text style={styles.metaVal}>{exportedTime}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Filter Scope Strip */}
        <View
          style={[styles.filterStrip, { borderLeftColor: activeTitle.accent }]}
        >
          <Text style={[styles.filterLead, { color: activeTitle.accent }]}>
            {tr("የሪፖርት ማጣሪያዎች:", "Report Scope:")}
          </Text>
          {filterLabels.length === 0 ? (
            <Text style={styles.filterTag}>
              {tr("ሁሉም የተጠናቀቁ ሪፖርቶች", "All Finalized Reports")}
            </Text>
          ) : (
            filterLabels.map((f, i) => (
              <Text key={i} style={styles.filterTag}>
                {f.label}: <Text style={styles.filterBold}>{f.value}</Text>
                {i < filterLabels.length - 1 ? "   |" : ""}
              </Text>
            ))
          )}
        </View>

        {/* Color-Coded 4-Card KPI Summary Strip */}
        {exportType === "salvage_detail" ? (
          <View style={styles.kpiGrid}>
            <View style={[styles.kpiCard, styles.kpiAmber]}>
              <Text style={styles.kpiLabel}>
                {tr("ጠቅላላ የቅሪት እቃዎች", "Total Salvage Items")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#92400e" }]}>
                {data.salvageItems.length}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("ጠቅላላ ብዛት", "Combined qty")}: {totalSalvageQty}
              </Text>
            </View>

            <View style={[styles.kpiCard, styles.kpiGreen]}>
              <Text style={styles.kpiLabel}>
                {tr("ቅሪት ያላቸው ሪፖርቶች", "Reports With Salvage")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#15803d" }]}>
                {data.summary.reportsWithSalvage} / {data.summary.totalReports}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("የተጠናቀቁ ሪፖርቶች", "of matched finalized reports")}
              </Text>
            </View>

            <View style={[styles.kpiCard, styles.kpiBlue]}>
              <Text style={styles.kpiLabel}>
                {tr("የቅሪት ምጣኔ", "Recovery Rate")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#233e90" }]}>
                {salvageRate}%
              </Text>
              <Text style={styles.kpiSub}>
                {data.summary.totalSalvageItems} / {data.summary.totalReplaceItems}{" "}
                {tr("ከመተኪያ እቃዎች", "replace parts")}
              </Text>
            </View>

            <View style={[styles.kpiCard, styles.kpiTeal]}>
              <Text style={styles.kpiLabel}>
                {tr("ቅርንጫፎች እና ሰርቬየሮች", "Branches & Surveyors")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#1965aa" }]}>
                {data.summary.uniqueBranches} / {data.summary.uniqueSurveyors}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("ንቁ ተሳታፊዎች", "Active branches / surveyors")}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.kpiGrid}>
            <View style={[styles.kpiCard, styles.kpiGreen]}>
              <Text style={styles.kpiLabel}>
                {tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#15803d" }]}>
                {data.summary.totalReports}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("ሙሉ", "Comp")}: {data.summary.comprehensiveCount} ·{" "}
                {tr("3ኛ ወገን", "3rd Party")}: {data.summary.thirdPartyCount} ·{" "}
                {data.summary.uniqueBranches} {tr("ቅርንጫፎች", "branches")}
              </Text>
            </View>

            <View style={[styles.kpiCard, styles.kpiRed]}>
              <Text style={styles.kpiLabel}>
                {tr("የሚለወጡ እቃዎች", "Replace Parts")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#dc2626" }]}>
                {data.summary.totalReplaceItems}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("አዲስ", "New")}: {data.summary.newPartsCount} ·{" "}
                {tr("ያገለገለ", "Used")}: {data.summary.usedPartsCount} |{" "}
                {tr("ኦሪጅናል", "OEM")}: {data.summary.genuinePartsCount}
              </Text>
            </View>

            <View style={[styles.kpiCard, styles.kpiBlue]}>
              <Text style={styles.kpiLabel}>
                {tr("የሚጠገኑ እቃዎች", "Repair Parts")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#233e90" }]}>
                {data.summary.totalRepairItems}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("ሰርቬየሮች", "Active surveyors")}: {data.summary.uniqueSurveyors}
              </Text>
            </View>

            <View style={[styles.kpiCard, styles.kpiAmber]}>
              <Text style={styles.kpiLabel}>
                {tr("ሪከቨሪ (ቅሪት እቃዎች)", "Salvage Recovery")}
              </Text>
              <Text style={[styles.kpiVal, { color: "#b45309" }]}>
                {data.summary.totalSalvageItems}
              </Text>
              <Text style={styles.kpiSub}>
                {data.summary.reportsWithSalvage} {tr("ሪፖርቶች", "reports")} ({salvageRate}%{" "}
                {tr("ከመተኪያ", "of replace")})
              </Text>
            </View>
          </View>
        )}

        {/* Section 1: Finalized Reports Register */}
        {showReportsTable && (
          <View>
            <View style={[styles.sectionBar, { borderLeftColor: "#233e90" }]}>
              <Text style={[styles.sectionHeading, { color: "#233e90" }]}>
                {exportType === "consolidated"
                  ? tr("1. የተጠናቀቁ ሪፖርቶች ዝርዝር", "1. Finalized Survey Reports Register")
                  : tr("የተጠናቀቁ ሪፖርቶች ዝርዝር", "Finalized Survey Reports Register")}
              </Text>
              <Text style={styles.sectionPill}>
                {data.rows.length} {tr("ሪፖርቶች", "reports")}
              </Text>
            </View>

            <View style={styles.table}>
              <View style={styles.theadBlue} fixed>
                <Text style={[styles.thLight, styles.colIdx]}>#</Text>
                <Text style={[styles.thLight, styles.colNo]}>
                  {tr("የሪፖርት ቁጥር / ክሌም", "Report No. / Claim")}
                </Text>
                <Text style={[styles.thLight, styles.colDate]}>
                  {tr("ቀን", "Date")}
                </Text>
                <Text style={[styles.thLight, styles.colBranch]}>
                  {tr("ቅርንጫፍ", "Branch")}
                </Text>
                <Text style={[styles.thLight, styles.colCov]}>
                  {tr("ሽፋን", "Coverage")}
                </Text>
                <Text style={[styles.thLight, styles.colVeh]}>
                  {tr("ሰሌዳ · ተሽከርካሪ · ሞዴል", "Plate & Vehicle")}
                </Text>
                <Text style={[styles.thLight, styles.colChassis]}>
                  {tr("ሻሲ / ሞተር ቁጥር", "Chassis / Engine")}
                </Text>
                <Text style={[styles.thLight, styles.colSurv]}>
                  {tr("ሰርቬየር", "Surveyor")}
                </Text>
                <Text style={[styles.thLight, styles.colRpl]}>
                  {tr("መተ", "Rpl")}
                </Text>
                <Text style={[styles.thLight, styles.colRpr]}>
                  {tr("ጥገ", "Rpr")}
                </Text>
                <Text style={[styles.thLight, styles.colSlv]}>
                  {tr("ቅሪ", "Slv")}
                </Text>
              </View>

              {data.rows.length === 0 ? (
                <Text style={styles.emptyBox}>
                  {tr(
                    "በተመረጡት ማጣሪያዎች ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም።",
                    "No finalized reports match the selected filters.",
                  )}
                </Text>
              ) : (
                <>
                  {data.rows.map((r, idx) => (
                    <View
                      key={r.id}
                      wrap={false}
                      style={[styles.tr, idx % 2 === 1 ? styles.trAlt : {}]}
                    >
                      <Text style={[styles.td, styles.colIdx, styles.tdMut]}>
                        {idx + 1}
                      </Text>
                      <View style={[styles.td, styles.colNo]}>
                        <Text style={styles.tdBlueBold}>{r.reportNo}</Text>
                        {r.claimRef && (
                          <Text style={styles.tdSub}>Claim: {r.claimRef}</Text>
                        )}
                      </View>
                      <View style={[styles.td, styles.colDate]}>
                        <Text style={styles.tdBold}>{r.reportDate}</Text>
                        {r.finalizedAt && (
                          <Text style={styles.tdSub}>
                            {r.finalizedAt.slice(11, 16)}
                          </Text>
                        )}
                      </View>
                      <View style={[styles.td, styles.colBranch]}>
                        <Text style={styles.tdBold}>{r.branchCode}</Text>
                        <Text style={styles.tdSub}>
                          {isAm ? r.branchNameAm : r.branchNameEn}
                        </Text>
                      </View>
                      <View style={[styles.td, styles.colCov, styles.badgeWrapCenter]}>
                        {r.coverage === "comprehensive" ? (
                          <Text style={styles.covPillComp}>
                            {tr("ሙሉ ኢንሹራንስ", "Comprehensive")}
                          </Text>
                        ) : r.coverage === "third_party" ? (
                          <Text style={styles.covPillThird}>
                            {tr("ሦስተኛ ወገን", "Third Party")}
                          </Text>
                        ) : (
                          <Text style={styles.tdMut}>—</Text>
                        )}
                      </View>
                      <View style={[styles.td, styles.colVeh]}>
                        <Text style={styles.tdBold}>{r.plateNo || "—"}</Text>
                        <Text style={styles.tdSub}>
                          {[r.vehicleType, r.model, r.manufactureYear]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </Text>
                      </View>
                      <View style={[styles.td, styles.colChassis]}>
                        <Text>{r.chassisNo || "—"}</Text>
                        {r.engineNo && (
                          <Text style={styles.tdSub}>Eng: {r.engineNo}</Text>
                        )}
                      </View>
                      <View style={[styles.td, styles.colSurv]}>
                        <Text style={styles.tdBold}>{r.surveyorName || "—"}</Text>
                        {r.surveyorPhone && (
                          <Text style={styles.tdSub}>{r.surveyorPhone}</Text>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.td,
                          styles.colRpl,
                          {
                            fontWeight: 700,
                            color: r.replaceCount > 0 ? "#dc2626" : "#94a3b8",
                          },
                        ]}
                      >
                        {r.replaceCount}
                      </Text>
                      <Text
                        style={[
                          styles.td,
                          styles.colRpr,
                          {
                            fontWeight: 700,
                            color: r.repairCount > 0 ? "#233e90" : "#94a3b8",
                          },
                        ]}
                      >
                        {r.repairCount}
                      </Text>
                      <View style={[styles.td, styles.colSlv]}>
                        {r.salvageCount > 0 ? (
                          <Text style={styles.slvQtyCell}>{r.salvageCount}</Text>
                        ) : (
                          <Text style={[styles.tdMut, { textAlign: "right" }]}>0</Text>
                        )}
                      </View>
                    </View>
                  ))}

                  <View style={styles.tfoot} wrap={false}>
                    <Text style={[styles.td, styles.colIdx]} />
                    <Text style={[styles.td, styles.colNo, styles.tdBold]}>
                      {tr("ጠቅላላ", "TOTAL")} ({data.rows.length})
                    </Text>
                    <Text style={[styles.td, styles.colDate]} />
                    <Text style={[styles.td, styles.colBranch]} />
                    <Text style={[styles.td, styles.colCov]} />
                    <Text style={[styles.td, styles.colVeh]} />
                    <Text style={[styles.td, styles.colChassis]} />
                    <Text style={[styles.td, styles.colSurv]} />
                    <Text
                      style={[
                        styles.td,
                        styles.colRpl,
                        styles.tdBold,
                        { color: "#dc2626" },
                      ]}
                    >
                      {data.summary.totalReplaceItems}
                    </Text>
                    <Text
                      style={[
                        styles.td,
                        styles.colRpr,
                        styles.tdBold,
                        { color: "#233e90" },
                      ]}
                    >
                      {data.summary.totalRepairItems}
                    </Text>
                    <Text
                      style={[
                        styles.td,
                        styles.colSlv,
                        styles.tdBold,
                        { color: "#92400e" },
                      ]}
                    >
                      {data.summary.totalSalvageItems}
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>
        )}

        {/* Section 2: Detailed Salvage / Recovery Items Register */}
        {showSalvageTable && (
          <View>
            <View style={[styles.sectionBar, { borderLeftColor: "#92400e" }]}>
              <Text style={[styles.sectionHeading, { color: "#92400e" }]}>
                {exportType === "consolidated"
                  ? tr(
                      "2. ለኩባንያ የሚመለሱ የቅሪት (Salvage) እቃዎች ዝርዝር ሪፖርት",
                      "2. Detailed Salvage & Company-Recovery Items Report",
                    )
                  : tr(
                      "ለኩባንያ የሚመለሱ የቅሪት (Salvage) እቃዎች ዝርዝር ሪፖርት",
                      "Detailed Salvage & Company-Recovery Items Report",
                    )}
              </Text>
              <Text
                style={[
                  styles.sectionPill,
                  { backgroundColor: "#fef3c7", color: "#92400e" },
                ]}
              >
                {data.salvageItems.length}{" "}
                {tr("የቅሪት እቃዎች", "salvage items")} · {tr("ብዛት", "Qty")}: {totalSalvageQty}
              </Text>
            </View>

            <View style={styles.table}>
              <View style={styles.theadAmber} fixed>
                <Text style={[styles.thLight, styles.sIdx]}>#</Text>
                <Text style={[styles.thLight, styles.sPart]}>
                  {tr("የእቃ ስም (አማርኛ / እንግሊዝኛ)", "Part Name (EN / AM)")}
                </Text>
                <Text style={[styles.thLight, styles.sPos]}>
                  {tr("ተ.ቁ", "Pos #")}
                </Text>
                <Text style={[styles.thLight, styles.sSpec]}>
                  {tr("ሁኔታ እና ምንጭ", "Condition & Origin")}
                </Text>
                <Text style={[styles.thLight, styles.sQty]}>
                  {tr("ብዛት", "Qty")}
                </Text>
                <Text style={[styles.thLight, styles.sReport]}>
                  {tr("የሪፖርት ቁጥር · ቀን · ክሌም", "Report No. · Date · Claim")}
                </Text>
                <Text style={[styles.thLight, styles.sVeh]}>
                  {tr("ተሽከርካሪ (ሰሌዳ · ሞዴል · ሻሲ)", "Vehicle & Chassis")}
                </Text>
                <Text style={[styles.thLight, styles.sSurveyor]}>
                  {tr("ሰርቬየር እና ቅርንጫፍ", "Surveyor & Branch")}
                </Text>
                <Text style={[styles.thLight, styles.sRemark]}>
                  {tr("የእቃ መግለጫ", "Part Remark")}
                </Text>
              </View>

              {data.salvageItems.length === 0 ? (
                <Text style={styles.emptyBox}>
                  {tr(
                    "በተመረጡት የተጠናቀቁ ሪፖርቶች ውስጥ ለኩባንያ የሚመለስ ቅሪት እቃ አልተመዘገበም።",
                    "No salvage / company-recovery items recorded in the matched finalized reports.",
                  )}
                </Text>
              ) : (
                <>
                  {data.salvageItems.map((s, idx) => {
                    const condText =
                      s.condition === "new"
                        ? tr("አዲስ", "New")
                        : s.condition === "used"
                          ? tr("ያገለገለ", "Used")
                          : "—";
                    const origText =
                      s.origin === "genuine"
                        ? tr("ኦሪጅናል", "Genuine")
                        : s.origin === "local"
                          ? tr("ሎካል", "Local")
                          : "";
                    const vehDesc = [s.vehicleType, s.model, s.manufactureYear]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <View
                        key={s.id}
                        wrap={false}
                        style={[
                          styles.tr,
                          idx % 2 === 1 ? styles.trSalvageAlt : {},
                        ]}
                      >
                        <Text style={[styles.td, styles.sIdx, styles.tdMut]}>
                          {idx + 1}
                        </Text>
                        <View style={[styles.td, styles.sPart]}>
                          <Text style={styles.tdBold}>
                            {isAm
                              ? s.partNameAm || s.partNameEn || "—"
                              : s.partNameEn || s.partNameAm || "—"}
                          </Text>
                          {s.partNameEn && s.partNameAm && (
                            <Text style={styles.tdSub}>
                              {isAm ? s.partNameEn : s.partNameAm}
                            </Text>
                          )}
                        </View>
                        <Text
                          style={[
                            styles.td,
                            styles.sPos,
                            styles.tdBold,
                            { color: "#475569" },
                          ]}
                        >
                          #{s.position}
                        </Text>
                        <View style={[styles.td, styles.sSpec]}>
                          <Text
                            style={{
                              textAlign: "center",
                              fontWeight: 700,
                              color: s.condition === "new" ? "#15803d" : "#475569",
                            }}
                          >
                            {condText}
                          </Text>
                          {origText && (
                            <Text
                              style={[
                                styles.tdSub,
                                {
                                  textAlign: "center",
                                  color: s.origin === "genuine" ? "#233e90" : "#64748b",
                                },
                              ]}
                            >
                              {origText}
                            </Text>
                          )}
                        </View>
                        <View style={[styles.td, styles.sQty]}>
                          <Text style={styles.slvQtyCell}>{s.quantity}</Text>
                        </View>
                        <View style={[styles.td, styles.sReport]}>
                          <Text style={styles.tdBlueBold}>{s.reportNo}</Text>
                          <Text style={styles.tdSub}>
                            {s.reportDate}
                            {s.claimRef ? ` · ${s.claimRef}` : ""}
                          </Text>
                        </View>
                        <View style={[styles.td, styles.sVeh]}>
                          <Text style={styles.tdBold}>
                            {s.plateNo || "—"}
                            {vehDesc ? ` · ${vehDesc}` : ""}
                          </Text>
                          <Text style={styles.tdSub}>
                            {tr("ሻሲ", "Chassis")}: {s.chassisNo || "—"}
                          </Text>
                        </View>
                        <View style={[styles.td, styles.sSurveyor]}>
                          <Text style={styles.tdBold}>{s.surveyorName || "—"}</Text>
                          <Text style={styles.tdSub}>
                            {s.branchCode}
                            {s.surveyorPhone ? ` · ${s.surveyorPhone}` : ""}
                          </Text>
                        </View>
                        <Text style={[styles.td, styles.sRemark, styles.tdMut]}>
                          {s.remark || "—"}
                        </Text>
                      </View>
                    );
                  })}

                  <View style={styles.tfootAmber} wrap={false}>
                    <Text style={[styles.td, styles.sIdx]} />
                    <Text style={[styles.td, styles.sPart, styles.tdBold]}>
                      {tr("ጠቅላላ የቅሪት እቃዎች", "TOTAL SALVAGE")} ({data.salvageItems.length})
                    </Text>
                    <Text style={[styles.td, styles.sPos]} />
                    <Text style={[styles.td, styles.sSpec]} />
                    <Text
                      style={[
                        styles.td,
                        styles.sQty,
                        styles.tdBold,
                        { color: "#92400e" },
                      ]}
                    >
                      {totalSalvageQty}
                    </Text>
                    <Text style={[styles.td, styles.sReport]} />
                    <Text style={[styles.td, styles.sVeh]} />
                    <Text style={[styles.td, styles.sSurveyor]} />
                    <Text style={[styles.td, styles.sRemark]} />
                  </View>
                </>
              )}
            </View>
          </View>
        )}

        {/* Section 3: Branch & Surveyor Analytics Summary Tables */}
        {showSummaryTables &&
          (data.summary.branchBreakdown.length > 0 ||
            data.summary.surveyorBreakdown.length > 0) && (
            <View>
              <View style={[styles.sectionBar, { borderLeftColor: "#1965aa" }]}>
                <Text style={[styles.sectionHeading, { color: "#1965aa" }]}>
                  {exportType === "consolidated"
                    ? tr(
                        "3. የቅርንጫፍ እና የሰርቬየር አፈጻጸም ማጠቃለያ",
                        "3. Branch & Surveyor Analytics Summary",
                      )
                    : tr(
                        "የቅርንጫፍ እና የሰርቬየር አፈጻጸም ማጠቃለያ",
                        "Branch & Surveyor Analytics Summary",
                      )}
                </Text>
                <Text
                  style={[
                    styles.sectionPill,
                    { backgroundColor: "#d4f3fc", color: "#1965aa" },
                  ]}
                >
                  {data.summary.uniqueBranches} {tr("ቅርንጫፎች", "branches")} ·{" "}
                  {data.summary.uniqueSurveyors} {tr("ሰርቬየሮች", "surveyors")}
                </Text>
              </View>

              <View style={styles.summaryTwoCol}>
                {data.summary.branchBreakdown.length > 0 && (
                  <View style={styles.summaryColHalf} wrap={false}>
                    <View style={styles.table}>
                      <View style={styles.theadBlue}>
                        <Text style={[styles.thLight, { width: "42%" }]}>
                          {tr("ቅርንጫፍ", "Branch")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "14%", textAlign: "right" }]}
                        >
                          {tr("ሪፖርት", "Rpts")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "14%", textAlign: "right" }]}
                        >
                          {tr("መተኪያ", "Rpl")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "14%", textAlign: "right" }]}
                        >
                          {tr("ጥገና", "Rpr")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "16%", textAlign: "right" }]}
                        >
                          {tr("ቅሪት", "Slv")}
                        </Text>
                      </View>
                      {data.summary.branchBreakdown.map((b, idx) => (
                        <View
                          key={b.key}
                          style={[styles.tr, idx % 2 === 1 ? styles.trAlt : {}]}
                        >
                          <Text style={[styles.td, styles.tdBold, { width: "42%" }]}>
                            {isAm ? b.labelAm : b.labelEn}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              styles.tdBold,
                              { width: "14%", textAlign: "right" },
                            ]}
                          >
                            {b.reports}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              { width: "14%", textAlign: "right", color: "#dc2626" },
                            ]}
                          >
                            {b.replaceItems}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              { width: "14%", textAlign: "right", color: "#233e90" },
                            ]}
                          >
                            {b.repairItems}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              {
                                width: "16%",
                                textAlign: "right",
                                color: "#b45309",
                                fontWeight: 700,
                              },
                            ]}
                          >
                            {b.salvageItems}
                          </Text>
                        </View>
                      ))}
                      <View style={styles.tfoot}>
                        <Text style={[styles.td, styles.tdBold, { width: "42%" }]}>
                          {tr("ጠቅላላ", "TOTAL")}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "14%", textAlign: "right" },
                          ]}
                        >
                          {data.summary.totalReports}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "14%", textAlign: "right", color: "#dc2626" },
                          ]}
                        >
                          {data.summary.totalReplaceItems}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "14%", textAlign: "right", color: "#233e90" },
                          ]}
                        >
                          {data.summary.totalRepairItems}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "16%", textAlign: "right", color: "#92400e" },
                          ]}
                        >
                          {data.summary.totalSalvageItems}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {data.summary.surveyorBreakdown.length > 0 && (
                  <View style={styles.summaryColHalf} wrap={false}>
                    <View style={styles.table}>
                      <View style={styles.theadTeal}>
                        <Text style={[styles.thLight, { width: "42%" }]}>
                          {tr("ሰርቬየር", "Surveyor")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "14%", textAlign: "right" }]}
                        >
                          {tr("ሪፖርት", "Rpts")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "14%", textAlign: "right" }]}
                        >
                          {tr("መተኪያ", "Rpl")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "14%", textAlign: "right" }]}
                        >
                          {tr("ጥገና", "Rpr")}
                        </Text>
                        <Text
                          style={[styles.thLight, { width: "16%", textAlign: "right" }]}
                        >
                          {tr("ቅሪት", "Slv")}
                        </Text>
                      </View>
                      {data.summary.surveyorBreakdown.map((s, idx) => (
                        <View
                          key={s.key}
                          style={[styles.tr, idx % 2 === 1 ? styles.trTealAlt : {}]}
                        >
                          <Text style={[styles.td, styles.tdBold, { width: "42%" }]}>
                            {s.labelEn}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              styles.tdBold,
                              { width: "14%", textAlign: "right" },
                            ]}
                          >
                            {s.reports}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              { width: "14%", textAlign: "right", color: "#dc2626" },
                            ]}
                          >
                            {s.replaceItems}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              { width: "14%", textAlign: "right", color: "#233e90" },
                            ]}
                          >
                            {s.repairItems}
                          </Text>
                          <Text
                            style={[
                              styles.td,
                              {
                                width: "16%",
                                textAlign: "right",
                                color: "#b45309",
                                fontWeight: 700,
                              },
                            ]}
                          >
                            {s.salvageItems}
                          </Text>
                        </View>
                      ))}
                      <View style={styles.tfoot}>
                        <Text style={[styles.td, styles.tdBold, { width: "42%" }]}>
                          {tr("ጠቅላላ", "TOTAL")}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "14%", textAlign: "right" },
                          ]}
                        >
                          {data.summary.totalReports}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "14%", textAlign: "right", color: "#dc2626" },
                          ]}
                        >
                          {data.summary.totalReplaceItems}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "14%", textAlign: "right", color: "#233e90" },
                          ]}
                        >
                          {data.summary.totalRepairItems}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            styles.tdBold,
                            { width: "16%", textAlign: "right", color: "#92400e" },
                          ]}
                        >
                          {data.summary.totalSalvageItems}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
              </View>
            </View>
          )}

        {/* Fixed Corporate Footer with page numbers */}
        <View style={styles.footer} fixed>
          <Text>
            Awash Insurance S.C. · Motor Damage Survey & Salvage Recovery System
          </Text>
          <Text>{exportedAt}</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `${tr("ገጽ", "Page")} ${pageNumber} / ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}
