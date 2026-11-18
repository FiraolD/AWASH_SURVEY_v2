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
import type { ExportFilters, ExportResult } from "@/server/queries/reports";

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
    paddingTop: 22,
    paddingBottom: 34,
    paddingHorizontal: 24,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  // Corporate 3-Zone Header matching Awash Insurance S.C. institutional standard
  corpHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1.8,
    borderBottomColor: "#005baa",
    paddingBottom: 8,
    marginBottom: 9,
  },
  headerLeft: {
    width: "22%",
    flexDirection: "row",
    alignItems: "center",
  },
  logo: {
    width: 34,
    height: 34,
    objectFit: "contain",
  },
  headerCenter: {
    width: "52%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  companyName: {
    fontSize: 12.5,
    fontWeight: 700,
    color: "#0f172a",
    textAlign: "center",
  },
  reportTitle: {
    fontSize: 10,
    fontWeight: 700,
    color: "#005baa",
    textAlign: "center",
    marginTop: 2,
  },
  reportSub: {
    fontSize: 7.2,
    color: "#64748b",
    textAlign: "center",
    marginTop: 1.5,
  },
  headerRight: {
    width: "26%",
    alignItems: "flex-end",
    justifyContent: "center",
  },
  metaTable: {
    width: "100%",
    borderLeftWidth: 0.75,
    borderLeftColor: "#e2e8f0",
    paddingLeft: 8,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 1.5,
  },
  metaKey: {
    width: 38,
    fontSize: 7.2,
    fontWeight: 700,
    color: "#475569",
    textAlign: "left",
  },
  metaColon: {
    width: 8,
    fontSize: 7.2,
    color: "#64748b",
    textAlign: "center",
  },
  metaVal: {
    flex: 1,
    fontSize: 7.2,
    color: "#0f172a",
    fontWeight: 700,
  },

  // Filter Scope Strip
  filterStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#f8fafc",
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 3,
    paddingVertical: 4.5,
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  filterLead: {
    fontSize: 7.2,
    fontWeight: 700,
    color: "#005baa",
  },
  filterTag: {
    fontSize: 7.2,
    color: "#334155",
  },
  filterBold: {
    fontWeight: 700,
    color: "#0f172a",
  },

  // Executive 4-Cell KPI Strip
  kpiRow: {
    flexDirection: "row",
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 3,
    marginBottom: 9,
    backgroundColor: "#ffffff",
  },
  kpiCell: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRightWidth: 0.75,
    borderRightColor: "#e2e8f0",
  },
  kpiCellLast: {
    borderRightWidth: 0,
  },
  kpiLabel: {
    fontSize: 6.8,
    fontWeight: 700,
    color: "#64748b",
    textTransform: "uppercase",
  },
  kpiVal: {
    fontSize: 13.5,
    fontWeight: 700,
    marginTop: 1.5,
    color: "#005baa",
  },
  kpiValSuccess: { color: "#15803d" },
  kpiValRep: { color: "#dc2626" },
  kpiValWarn: { color: "#b45309" },
  kpiSub: {
    fontSize: 6.7,
    color: "#475569",
    marginTop: 1.5,
  },

  // Section Banner Headings
  sectionBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
    paddingBottom: 3,
    marginTop: 10,
    marginBottom: 5,
  },
  sectionHeading: {
    fontSize: 9.5,
    fontWeight: 700,
    color: "#0f172a",
  },
  sectionNote: {
    fontSize: 7.2,
    color: "#64748b",
  },

  // Tables
  table: {
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 2,
  },
  thead: {
    flexDirection: "row",
    backgroundColor: "#005baa",
    borderBottomWidth: 0.75,
    borderBottomColor: "#004687",
  },
  theadSalvage: {
    flexDirection: "row",
    backgroundColor: "#92400e",
    borderBottomWidth: 0.75,
    borderBottomColor: "#78350f",
  },
  theadSub: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderBottomWidth: 0.75,
    borderBottomColor: "#cbd5e1",
  },
  tr: {
    flexDirection: "row",
    borderBottomWidth: 0.6,
    borderBottomColor: "#e2e8f0",
  },
  trAlt: {
    backgroundColor: "#f8fafc",
  },
  trSalvageAlt: {
    backgroundColor: "#fffbeb",
  },
  tfoot: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderTopWidth: 0.75,
    borderTopColor: "#94a3b8",
  },
  thLight: {
    paddingVertical: 4.5,
    paddingHorizontal: 4,
    fontSize: 6.9,
    fontWeight: 700,
    color: "#ffffff",
  },
  thDark: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    fontSize: 6.8,
    fontWeight: 700,
    color: "#334155",
  },
  td: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    fontSize: 7.1,
    color: "#0f172a",
  },
  tdSub: {
    fontSize: 6.4,
    color: "#475569",
    marginTop: 1,
  },
  tdBold: {
    fontWeight: 700,
    color: "#0f172a",
  },
  tdMut: {
    color: "#475569",
  },

  // Main Reports table column widths (sum = 100%)
  colIdx: { width: "3.5%", textAlign: "right" },
  colNo: { width: "12.5%" },
  colDate: { width: "8.5%" },
  colBranch: { width: "8.5%" },
  colCov: { width: "9%" },
  colVeh: { width: "22%" },
  colChassis: { width: "14%" },
  colSurv: { width: "13%" },
  colCounts: { width: "9%", textAlign: "right" },

  // Salvage Detailed table column widths (sum = 100%)
  sIdx: { width: "3.5%", textAlign: "right" },
  sPart: { width: "21%" },
  sSpec: { width: "13.5%" },
  sReport: { width: "14.5%" },
  sVeh: { width: "20.5%" },
  sSurveyor: { width: "14.5%" },
  sRemark: { width: "12.5%" },

  emptyBox: {
    padding: 14,
    textAlign: "center",
    color: "#64748b",
    fontSize: 8,
  },

  // Breakdown per report
  breakdownReport: {
    marginTop: 7,
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 2,
  },
  breakdownHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#eff6fc",
    paddingVertical: 4.5,
    paddingHorizontal: 7,
    borderBottomWidth: 0.75,
    borderBottomColor: "#bfdbfe",
  },
  breakdownTitle: {
    fontSize: 7.8,
    fontWeight: 700,
    color: "#005baa",
  },
  breakdownSub: {
    fontSize: 7.1,
    color: "#334155",
  },
  breakdownSubRow: {
    backgroundColor: "#f8fafc",
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderBottomWidth: 0.6,
    borderBottomColor: "#e2e8f0",
    fontSize: 6.9,
    color: "#475569",
  },

  // Fixed footer
  footer: {
    position: "absolute",
    bottom: 12,
    left: 24,
    right: 24,
    flexDirection: "row",
    justifyContent: "space-between",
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
  const exportType = filters.exportType ?? "reports_register";

  const showSummaryTables =
    exportType === "executive_summary" || exportType === "consolidated";
  const showReportsTable =
    exportType === "reports_register" || exportType === "consolidated";
  const showSalvageTable =
    exportType === "salvage_detail" || exportType === "consolidated";
  const showPartsBreakdown =
    exportType === "parts_breakdown" || exportType === "consolidated";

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

  const reportTitles: Record<typeof exportType, { title: string; sub: string }> = {
    reports_register: {
      title: tr(
        "የተጠናቀቁ የተሽከርካሪ ጉዳት ዳሰሳ ሪፖርቶች ዝርዝር",
        "Finalized Motor Damage Survey Reports Register",
      ),
      sub: tr(
        "የካሳ እና የቴክኒክ ምርመራ የስራ ክፍል — የተጠናቀቁ ሪፖርቶች",
        "Motor Claims & Technical Assessment · Finalized Reports List",
      ),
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
    },
    parts_breakdown: {
      title: tr(
        "የተለወጡ እና የተጠገኑ እቃዎች ዝርዝር ሪፖርት",
        "Itemized Replace & Repair Parts Breakdown Report",
      ),
      sub: tr(
        "በእያንዳንዱ የተጠናቀቀ ሪፖርት ውስጥ የተመዘገቡ እቃዎች ዝርዝር",
        "Complete Line-Item Spare Parts & Repair Breakdown",
      ),
    },
    executive_summary: {
      title: tr(
        "የቅርንጫፍ እና የሰርቬየር አፈጻጸም ማጠቃለያ ሪፖርት",
        "Executive Branch & Surveyor Analytics Summary",
      ),
      sub: tr(
        "በቅርንጫፍ እና በሰርቬየር የተጠናቀቁ ሪፖርቶች ትንተና",
        "Management Overview · Branch & Surveyor Breakdown",
      ),
    },
    consolidated: {
      title: tr(
        "የተጠናቀቁ የተሽከርካሪ ጉዳት ዳሰሳ እና ቅሪት (Salvage) ሪፖርት",
        "Consolidated Motor Damage Survey & Salvage Recovery Report",
      ),
      sub: tr(
        "የካሳ እና የቴክኒክ ምርመራ የስራ ክፍል — ሙሉ የተቀናጀ ሪፖርት",
        "Motor Claims & Technical Assessment · Full Consolidated Export",
      ),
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
        <View style={styles.corpHeader} fixed>
          <View style={styles.headerLeft}>
            {LOGO_DATA_URL && <Image src={LOGO_DATA_URL} style={styles.logo} />}
          </View>

          <View style={styles.headerCenter}>
            <Text style={styles.companyName}>
              {tr("አዋሽ ኢንሹራንስ አ.ማ. · Awash Insurance S.C.", "Awash Insurance S.C.")}
            </Text>
            <Text style={styles.reportTitle}>{activeTitle.title}</Text>
            <Text style={styles.reportSub}>{activeTitle.sub}</Text>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.metaTable}>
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
              <View style={styles.metaRow}>
                <Text style={styles.metaKey}>{tr("ሰዓት", "Time")}</Text>
                <Text style={styles.metaColon}>:</Text>
                <Text style={styles.metaVal}>{exportedTime}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Filter Scope Strip */}
        <View style={styles.filterStrip}>
          <Text style={styles.filterLead}>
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

        {/* Executive KPI Summary Strip */}
        {exportType === "salvage_detail" ? (
          <View style={styles.kpiRow}>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>
                {tr("ጠቅላላ የቅሪት እቃዎች", "Total Salvage Items")}
              </Text>
              <Text style={[styles.kpiVal, styles.kpiValWarn]}>
                {data.salvageItems.length}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("ጠቅላላ ብዛት", "Combined qty")}: {totalSalvageQty}
              </Text>
            </View>

            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>
                {tr("ቅሪት ያላቸው ሪፖርቶች", "Reports With Salvage")}
              </Text>
              <Text style={[styles.kpiVal, styles.kpiValSuccess]}>
                {data.summary.reportsWithSalvage} / {data.summary.totalReports}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("የተጠናቀቁ ሪፖርቶች", "of matched finalized reports")}
              </Text>
            </View>

            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>
                {tr("የቅሪት ምጣኔ", "Recovery Rate")}
              </Text>
              <Text style={styles.kpiVal}>{salvageRate}%</Text>
              <Text style={styles.kpiSub}>
                {data.summary.totalSalvageItems} / {data.summary.totalReplaceItems}{" "}
                {tr("ከመተኪያ እቃዎች", "replace parts")}
              </Text>
            </View>

            <View style={[styles.kpiCell, styles.kpiCellLast]}>
              <Text style={styles.kpiLabel}>
                {tr("ቅርንጫፎች እና ሰርቬየሮች", "Branches & Surveyors")}
              </Text>
              <Text style={styles.kpiVal}>
                {data.summary.uniqueBranches} / {data.summary.uniqueSurveyors}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("ንቁ ተሳታፊዎች", "Branches / Active surveyors")}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.kpiRow}>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>
                {tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports")}
              </Text>
              <Text style={[styles.kpiVal, styles.kpiValSuccess]}>
                {data.summary.totalReports}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("ሙሉ", "Comp")}: {data.summary.comprehensiveCount}  ·{" "}
                {tr("3ኛ ወገን", "3rd Party")}: {data.summary.thirdPartyCount}  ·{" "}
                {data.summary.uniqueBranches} {tr("ቅርንጫፎች", "branches")}
              </Text>
            </View>

            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>
                {tr("የሚለወጡ እቃዎች", "Replace Parts")}
              </Text>
              <Text style={[styles.kpiVal, styles.kpiValRep]}>
                {data.summary.totalReplaceItems}
              </Text>
              <Text style={styles.kpiSub}>
                {tr("አዲስ", "New")}: {data.summary.newPartsCount} ·{" "}
                {tr("ያገለገለ", "Used")}: {data.summary.usedPartsCount} |{" "}
                {tr("ኦሪጅናል", "OEM")}: {data.summary.genuinePartsCount} ·{" "}
                {tr("ሎካል", "Local")}: {data.summary.localPartsCount}
              </Text>
            </View>

            <View style={styles.kpiCell}>
              <Text style={styles.kpiLabel}>
                {tr("የሚጠገኑ እቃዎች", "Repair Parts")}
              </Text>
              <Text style={styles.kpiVal}>{data.summary.totalRepairItems}</Text>
              <Text style={styles.kpiSub}>
                {tr("ሰርቬየሮች", "Active surveyors")}: {data.summary.uniqueSurveyors}
              </Text>
            </View>

            <View style={[styles.kpiCell, styles.kpiCellLast]}>
              <Text style={styles.kpiLabel}>
                {tr("ሪከቨሪ (ቅሪት እቃዎች)", "Salvage Recovery Items")}
              </Text>
              <Text style={[styles.kpiVal, styles.kpiValWarn]}>
                {data.summary.totalSalvageItems}
              </Text>
              <Text style={styles.kpiSub}>
                {data.summary.reportsWithSalvage} {tr("ሪፖርቶች", "reports")} ({salvageRate}%{" "}
                {tr("ከመተኪያ", "of replace")})
              </Text>
            </View>
          </View>
        )}

        {/* Executive Summary Tables (Branch & Surveyor Breakdown) */}
        {showSummaryTables && data.summary.branchBreakdown.length > 0 && (
          <View wrap={false}>
            <View style={styles.sectionBar}>
              <Text style={styles.sectionHeading}>
                {tr("የቅርንጫፍ ማጠቃለያ", "Branch Summary")}
              </Text>
              <Text style={styles.sectionNote}>
                {tr("በቅርንጫፍ የተጠናቀቁ ሪፖርቶች እና እቃዎች ድምር", "Aggregated totals per branch")}
              </Text>
            </View>
            <View style={styles.table}>
              <View style={styles.theadSub}>
                <Text style={[styles.thDark, { width: "40%" }]}>
                  {tr("ቅርንጫፍ", "Branch")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("ሪፖርቶች", "Reports")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("መተኪያ", "Replace")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("ጥገና", "Repair")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("ቅሪት (Salvage)", "Salvage")}
                </Text>
              </View>
              {data.summary.branchBreakdown.map((b, idx) => (
                <View
                  key={b.key}
                  style={[styles.tr, idx % 2 === 1 ? styles.trAlt : {}]}
                >
                  <Text style={[styles.td, styles.tdBold, { width: "40%" }]}>
                    {isAm ? b.labelAm : b.labelEn}
                  </Text>
                  <Text style={[styles.td, { width: "15%", textAlign: "right" }]}>
                    {b.reports}
                  </Text>
                  <Text
                    style={[
                      styles.td,
                      { width: "15%", textAlign: "right", color: "#dc2626" },
                    ]}
                  >
                    {b.replaceItems}
                  </Text>
                  <Text
                    style={[
                      styles.td,
                      { width: "15%", textAlign: "right", color: "#005baa" },
                    ]}
                  >
                    {b.repairItems}
                  </Text>
                  <Text
                    style={[
                      styles.td,
                      { width: "15%", textAlign: "right", color: "#b45309", fontWeight: 700 },
                    ]}
                  >
                    {b.salvageItems}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {exportType === "executive_summary" && data.summary.surveyorBreakdown.length > 0 && (
          <View wrap={false}>
            <View style={styles.sectionBar}>
              <Text style={styles.sectionHeading}>
                {tr("የሰርቬየሮች አፈጻጸም ማጠቃለያ", "Surveyor Activity Summary")}
              </Text>
              <Text style={styles.sectionNote}>
                {tr("በሰርቬየር የተጠናቀቁ ሪፖርቶች እና እቃዎች ድምር", "Aggregated totals per surveyor")}
              </Text>
            </View>
            <View style={styles.table}>
              <View style={styles.theadSub}>
                <Text style={[styles.thDark, { width: "40%" }]}>
                  {tr("ሰርቬየር", "Surveyor")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("ሪፖርቶች", "Reports")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("መተኪያ", "Replace")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("ጥገና", "Repair")}
                </Text>
                <Text style={[styles.thDark, { width: "15%", textAlign: "right" }]}>
                  {tr("ቅሪት (Salvage)", "Salvage")}
                </Text>
              </View>
              {data.summary.surveyorBreakdown.map((s, idx) => (
                <View
                  key={s.key}
                  style={[styles.tr, idx % 2 === 1 ? styles.trAlt : {}]}
                >
                  <Text style={[styles.td, styles.tdBold, { width: "40%" }]}>
                    {s.labelEn}
                  </Text>
                  <Text style={[styles.td, { width: "15%", textAlign: "right" }]}>
                    {s.reports}
                  </Text>
                  <Text
                    style={[
                      styles.td,
                      { width: "15%", textAlign: "right", color: "#dc2626" },
                    ]}
                  >
                    {s.replaceItems}
                  </Text>
                  <Text
                    style={[
                      styles.td,
                      { width: "15%", textAlign: "right", color: "#005baa" },
                    ]}
                  >
                    {s.repairItems}
                  </Text>
                  <Text
                    style={[
                      styles.td,
                      { width: "15%", textAlign: "right", color: "#b45309", fontWeight: 700 },
                    ]}
                  >
                    {s.salvageItems}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Finalized Reports Summary Table */}
        {showReportsTable && (
          <View>
            <View style={styles.sectionBar}>
              <Text style={styles.sectionHeading}>
                {exportType === "consolidated"
                  ? tr("1. የተጠናቀቁ ሪፖርቶች ዝርዝር", "1. Finalized Survey Reports")
                  : tr("የተጠናቀቁ ሪፖርቶች ዝርዝር", "Finalized Survey Reports")}
              </Text>
              <Text style={styles.sectionNote}>
                {data.rows.length} {tr("ሪፖርቶች", "reports matched")}
              </Text>
            </View>

            <View style={styles.table}>
              <View style={styles.thead} fixed>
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
                <Text style={[styles.thLight, styles.colCounts]}>Rpl / Rpr / Slv</Text>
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
                        <Text style={styles.tdBold}>{r.reportNo}</Text>
                        {r.claimRef && (
                          <Text style={styles.tdSub}>Claim: {r.claimRef}</Text>
                        )}
                      </View>
                      <View style={[styles.td, styles.colDate]}>
                        <Text style={styles.tdMut}>{r.reportDate}</Text>
                      </View>
                      <View style={[styles.td, styles.colBranch]}>
                        <Text style={styles.tdBold}>{r.branchCode}</Text>
                        <Text style={styles.tdSub}>
                          {isAm ? r.branchNameAm : r.branchNameEn}
                        </Text>
                      </View>
                      <Text style={[styles.td, styles.colCov]}>
                        {r.coverage === "comprehensive"
                          ? tr("ሙሉ", "Comprehensive")
                          : r.coverage === "third_party"
                            ? tr("ሦስተኛ ወገን", "Third party")
                            : "—"}
                      </Text>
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
                      <Text style={[styles.td, styles.colCounts, styles.tdBold]}>
                        {r.replaceCount} / {r.repairCount} / {r.salvageCount}
                      </Text>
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
                    <Text style={[styles.td, styles.colCounts, styles.tdBold]}>
                      {data.summary.totalReplaceItems} / {data.summary.totalRepairItems} /{" "}
                      {data.summary.totalSalvageItems}
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>
        )}

        {/* Detailed Salvage / Recovery Items Register */}
        {showSalvageTable && (
          <View>
            <View style={styles.sectionBar}>
              <Text style={styles.sectionHeading}>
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
              <Text style={styles.sectionNote}>
                {data.salvageItems.length}{" "}
                {tr("የቅሪት እቃዎች", "salvage items requiring recovery")}
              </Text>
            </View>

            <View style={styles.table}>
              <View style={styles.theadSalvage} fixed>
                <Text style={[styles.thLight, styles.sIdx]}>#</Text>
                <Text style={[styles.thLight, styles.sPart]}>
                  {tr("የእቃ ስም (አማርኛ / እንግሊዝኛ)", "Part Name (EN / AM)")}
                </Text>
                <Text style={[styles.thLight, styles.sSpec]}>
                  {tr("ተ.ቁ · ሁኔታ · ምንጭ · ብዛት", "Pos # · Spec · Qty")}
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
                        style={[styles.tr, idx % 2 === 1 ? styles.trSalvageAlt : {}]}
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
                        <View style={[styles.td, styles.sSpec]}>
                          <Text style={styles.tdBold}>
                            #{s.position} · {condText}
                            {origText ? ` / ${origText}` : ""}
                          </Text>
                          <Text style={styles.tdSub}>
                            {tr("ብዛት", "Qty")}: {s.quantity}
                          </Text>
                        </View>
                        <View style={[styles.td, styles.sReport]}>
                          <Text style={styles.tdBold}>{s.reportNo}</Text>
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

                  <View style={styles.tfoot} wrap={false}>
                    <Text style={[styles.td, styles.sIdx]} />
                    <Text style={[styles.td, styles.sPart, styles.tdBold]}>
                      {tr("ጠቅላላ የቅሪት እቃዎች", "TOTAL SALVAGE")} ({data.salvageItems.length})
                    </Text>
                    <Text style={[styles.td, styles.sSpec, styles.tdBold]}>
                      {tr("ጠቅላላ ብዛት", "Qty")}: {totalSalvageQty}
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

        {/* Complete Itemized Parts Breakdown by Report */}
        {showPartsBreakdown && data.rows.length > 0 && (
          <View>
            <View style={styles.sectionBar}>
              <Text style={styles.sectionHeading}>
                {exportType === "consolidated"
                  ? tr(
                      "3. የእያንዳንዱ ሪፖርት ሙሉ የእቃዎች ዝርዝር (Replace & Repair)",
                      "3. Complete Itemized Parts Breakdown by Report",
                    )
                  : tr(
                      "የእያንዳንዱ ሪፖርት ሙሉ የእቃዎች ዝርዝር (Replace & Repair)",
                      "Complete Itemized Parts Breakdown by Report",
                    )}
              </Text>
              <Text style={styles.sectionNote}>
                {data.summary.totalReplaceItems + data.summary.totalRepairItems}{" "}
                {tr("ጠቅላላ እቃዎች", "total parts across reports")}
              </Text>
            </View>

            {data.rows.map((r) => {
              const veh = [r.vehicleType, r.model, r.manufactureYear]
                .filter(Boolean)
                .join(" ");
              return (
                <View key={`items-${r.id}`} style={styles.breakdownReport}>
                  <View style={styles.breakdownHead} wrap={false}>
                    <Text style={styles.breakdownTitle}>
                      {r.reportNo} · {r.plateNo || "—"} ({r.branchCode}
                      {r.claimRef ? ` · ${r.claimRef}` : ""})
                    </Text>
                    <Text style={styles.breakdownSub}>
                      {r.reportDate} · {tr("ሰርቬየር", "Surveyor")}: {r.surveyorName || "—"} ·{" "}
                      {tr("መተኪያ", "Replace")}: {r.replaceCount} |{" "}
                      {tr("ጥገና", "Repair")}: {r.repairCount} |{" "}
                      {tr("ቅሪት", "Salvage")}: {r.salvageCount}
                    </Text>
                  </View>
                  <Text style={styles.breakdownSubRow}>
                    {tr("ተሽከርካሪ", "Vehicle")}: {veh || "—"}   |{" "}
                    {tr("ሻሲ", "Chassis")}: {r.chassisNo || "—"}   |{" "}
                    {tr("ሽፋን", "Coverage")}:{" "}
                    {r.coverage === "comprehensive"
                      ? tr("ሙሉ", "Comprehensive")
                      : r.coverage === "third_party"
                        ? tr("ሦስተኛ ወገን", "Third party")
                        : "—"}
                    {r.remarks ? `   |   ${tr("አስተያየት", "Remarks")}: ${r.remarks}` : ""}
                  </Text>

                  {r.items.length === 0 ? (
                    <Text style={[styles.td, styles.tdMut, { paddingHorizontal: 7 }]}>
                      {tr("ምንም እቃ አልተመዘገበም", "No parts listed")}
                    </Text>
                  ) : (
                    r.items.map((it, i) => (
                      <View
                        key={it.id}
                        wrap={false}
                        style={[styles.tr, i % 2 === 1 ? styles.trAlt : {}]}
                      >
                        <Text style={[styles.td, { width: "4.5%", textAlign: "right" }]}>
                          {it.position}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            {
                              width: "9.5%",
                              fontWeight: 700,
                              color: it.action === "replace" ? "#dc2626" : "#005baa",
                            },
                          ]}
                        >
                          {it.action === "replace"
                            ? tr("መተኪያ", "REPLACE")
                            : tr("ጥገና", "REPAIR")}
                        </Text>
                        <Text style={[styles.td, { width: "36%" }]}>
                          {isAm
                            ? [it.nameAm, it.nameEn].filter(Boolean).join(" / ") || "—"
                            : [it.nameEn, it.nameAm].filter(Boolean).join(" / ") || "—"}
                        </Text>
                        <Text style={[styles.td, { width: "16%" }]}>
                          {it.action === "replace"
                            ? [
                                it.condition === "new"
                                  ? tr("አዲስ", "New")
                                  : it.condition === "used"
                                    ? tr("ያገለገለ", "Used")
                                    : "",
                                it.origin === "genuine"
                                  ? tr("ኦሪጅናል", "Genuine")
                                  : it.origin === "local"
                                    ? tr("ሎካል", "Local")
                                    : "",
                              ]
                                .filter(Boolean)
                                .join(" · ") || "—"
                            : "—"}
                        </Text>
                        <Text
                          style={[
                            styles.td,
                            {
                              width: "11%",
                              fontWeight: it.isRecovery ? 700 : 400,
                              color: it.isRecovery ? "#b45309" : "#64748b",
                            },
                          ]}
                        >
                          {it.isRecovery
                            ? tr("ቅሪት (SALVAGE)", "SALVAGE")
                            : "—"}
                        </Text>
                        <Text style={[styles.td, { width: "5%", textAlign: "right" }]}>
                          {it.quantity}
                        </Text>
                        <Text style={[styles.td, styles.tdMut, { width: "18%" }]}>
                          {it.remark || "—"}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              );
            })}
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
