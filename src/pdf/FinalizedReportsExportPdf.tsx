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
    fontSize: 8.2,
    paddingTop: 26,
    paddingBottom: 38,
    paddingHorizontal: 26,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1.5,
    borderBottomColor: "#005baa",
    paddingBottom: 8,
    marginBottom: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logo: {
    width: 28,
    height: 28,
    objectFit: "contain",
  },
  title: {
    fontSize: 13,
    fontWeight: 700,
    color: "#0f172a",
  },
  subtitle: {
    fontSize: 8,
    color: "#64748b",
    marginTop: 1,
  },
  metaRight: {
    alignItems: "flex-end",
  },
  metaLine: {
    fontSize: 7.5,
    color: "#475569",
  },
  filterStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 4,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginBottom: 9,
  },
  filterTag: {
    fontSize: 7.3,
    color: "#334155",
  },
  filterBold: {
    fontWeight: 700,
    color: "#0f172a",
  },
  kpiRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 4,
    marginBottom: 10,
  },
  kpiCell: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  kpiCellLast: {
    borderRightWidth: 0,
  },
  kpiLabel: {
    fontSize: 7,
    color: "#64748b",
    textTransform: "uppercase",
  },
  kpiVal: {
    fontSize: 13,
    fontWeight: 700,
    marginTop: 2,
    color: "#005baa",
  },
  kpiValSuccess: {
    color: "#15803d",
  },
  kpiValRep: {
    color: "#dc2626",
  },
  kpiValWarn: {
    color: "#b45309",
  },
  sectionHeading: {
    fontSize: 9.5,
    fontWeight: 700,
    color: "#0f172a",
    marginTop: 10,
    marginBottom: 5,
  },
  table: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 3,
  },
  thead: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
  },
  tr: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: "#e2e8f0",
  },
  trAlt: {
    backgroundColor: "#f8fafc",
  },
  th: {
    paddingVertical: 5,
    paddingHorizontal: 4,
    fontSize: 7,
    fontWeight: 700,
    color: "#334155",
  },
  td: {
    paddingVertical: 4.5,
    paddingHorizontal: 4,
    fontSize: 7.4,
    color: "#0f172a",
  },
  tdMut: {
    color: "#475569",
  },
  colIdx: { width: "4%", textAlign: "right" },
  colNo: { width: "12%" },
  colDate: { width: "9%" },
  colBranch: { width: "8%" },
  colCov: { width: "10%" },
  colPlate: { width: "10%" },
  colVeh: { width: "16%" },
  colChassis: { width: "13%" },
  colSurv: { width: "10%" },
  colCounts: { width: "8%", textAlign: "right" },
  emptyBox: {
    padding: 20,
    textAlign: "center",
    color: "#64748b",
    fontSize: 9,
  },
  breakdownReport: {
    marginTop: 7,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 3,
  },
  breakdownHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#eff6fc",
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#bfdbfe",
  },
  breakdownTitle: {
    fontSize: 8,
    fontWeight: 700,
    color: "#005baa",
  },
  breakdownSub: {
    fontSize: 7.5,
    color: "#334155",
  },
  footer: {
    position: "absolute",
    bottom: 14,
    left: 26,
    right: 26,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.75,
    borderTopColor: "#e2e8f0",
    paddingTop: 5,
    fontSize: 7,
    color: "#64748b",
  },
});

export function FinalizedReportsExportPdf({
  data,
  filters,
  locale,
  exportedBy,
  exportedAt,
  filterLabels,
}: {
  data: ExportResult;
  filters: ExportFilters;
  locale: "en" | "am";
  exportedBy: string;
  exportedAt: string;
  filterLabels: Array<{ label: string; value: string }>;
}) {
  const isAm = locale === "am";
  const tr = (am: string, en: string) => (isAm ? am : en);

  return (
    <Document title={tr("የተጠናቀቁ የዳሰሳ ሪፖርቶች", "Finalized Survey Reports Export")}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Header */}
        <View style={styles.header} fixed>
          <View style={styles.brandRow}>
            {LOGO_DATA_URL && <Image src={LOGO_DATA_URL} style={styles.logo} />}
            <View>
              <Text style={styles.title}>
                {tr(
                  "አዋሽ ኢንሹራንስ · የተጠናቀቁ የዳሰሳ ሪፖርቶች",
                  "Awash Insurance · Finalized Survey Reports",
                )}
              </Text>
              <Text style={styles.subtitle}>
                {tr(
                  "የተጠናቀቁ (Finalized) ሪፖርቶች ማጠቃለያ መግለጫ",
                  "Official finalized motor damage assessment summary",
                )}
              </Text>
            </View>
          </View>
          <View style={styles.metaRight}>
            <Text style={styles.metaLine}>
              {tr("የተዘጋጀበት ጊዜ", "Generated")}: {exportedAt}
            </Text>
            <Text style={styles.metaLine}>
              {tr("ያዘጋጀው", "Prepared by")}: {exportedBy}
            </Text>
          </View>
        </View>

        {/* Applied filters strip */}
        <View style={styles.filterStrip}>
          <Text style={[styles.filterTag, styles.filterBold]}>
            {tr("ማጣሪያዎች:", "Filters:")}
          </Text>
          {filterLabels.length === 0 ? (
            <Text style={styles.filterTag}>
              {tr("ሁሉም የተጠናቀቁ ሪፖርቶች", "All finalized reports")}
            </Text>
          ) : (
            filterLabels.map((f, i) => (
              <Text key={i} style={styles.filterTag}>
                {f.label}: <Text style={styles.filterBold}>{f.value}</Text>
                {i < filterLabels.length - 1 ? "  |" : ""}
              </Text>
            ))
          )}
        </View>

        {/* KPI summary strip */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCell}>
            <Text style={styles.kpiLabel}>
              {tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports")}
            </Text>
            <Text style={[styles.kpiVal, styles.kpiValSuccess]}>
              {data.summary.totalReports}
            </Text>
          </View>
          <View style={styles.kpiCell}>
            <Text style={styles.kpiLabel}>{tr("መተኪያ እቃዎች", "Replace Parts")}</Text>
            <Text style={[styles.kpiVal, styles.kpiValRep]}>
              {data.summary.totalReplaceItems}
            </Text>
          </View>
          <View style={styles.kpiCell}>
            <Text style={styles.kpiLabel}>{tr("ጥገና እቃዎች", "Repair Parts")}</Text>
            <Text style={styles.kpiVal}>{data.summary.totalRepairItems}</Text>
          </View>
          <View style={[styles.kpiCell, styles.kpiCellLast]}>
            <Text style={styles.kpiLabel}>{tr("ሪከቨሪ (ቅሪት)", "Salvage Returns")}</Text>
            <Text style={[styles.kpiVal, styles.kpiValWarn]}>
              {data.summary.totalSalvageItems}
            </Text>
          </View>
        </View>

        {/* Main Finalized Reports Table */}
        <View style={styles.table}>
          <View style={styles.thead} fixed>
            <Text style={[styles.th, styles.colIdx]}>#</Text>
            <Text style={[styles.th, styles.colNo]}>
              {tr("የሪፖርት ቁጥር", "Report No.")}
            </Text>
            <Text style={[styles.th, styles.colDate]}>{tr("ቀን", "Date")}</Text>
            <Text style={[styles.th, styles.colBranch]}>
              {tr("ቅርንጫፍ", "Branch")}
            </Text>
            <Text style={[styles.th, styles.colCov]}>{tr("ሽፋን", "Coverage")}</Text>
            <Text style={[styles.th, styles.colPlate]}>{tr("ሰሌዳ", "Plate")}</Text>
            <Text style={[styles.th, styles.colVeh]}>
              {tr("ተሽከርካሪ / ሞዴል", "Vehicle / Model")}
            </Text>
            <Text style={[styles.th, styles.colChassis]}>
              {tr("ሻሲ ቁጥር", "Chassis No.")}
            </Text>
            <Text style={[styles.th, styles.colSurv]}>
              {tr("ሰርቬየር", "Surveyor")}
            </Text>
            <Text style={[styles.th, styles.colCounts]}>Rpl/Rpr/Slv</Text>
          </View>

          {data.rows.length === 0 ? (
            <Text style={styles.emptyBox}>
              {tr(
                "በተመረጡት ማጣሪያዎች ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም።",
                "No finalized reports match the selected filters.",
              )}
            </Text>
          ) : (
            data.rows.map((r, idx) => (
              <View
                key={r.id}
                wrap={false}
                style={[styles.tr, idx % 2 === 1 ? styles.trAlt : {}]}
              >
                <Text style={[styles.td, styles.colIdx, styles.tdMut]}>
                  {idx + 1}
                </Text>
                <Text style={[styles.td, styles.colNo, { fontWeight: 700 }]}>
                  {r.reportNo}
                </Text>
                <Text style={[styles.td, styles.colDate, styles.tdMut]}>
                  {r.reportDate}
                </Text>
                <Text style={[styles.td, styles.colBranch]}>{r.branchCode}</Text>
                <Text style={[styles.td, styles.colCov]}>
                  {r.coverage === "comprehensive"
                    ? tr("ሙሉ", "Comprehensive")
                    : r.coverage === "third_party"
                      ? tr("ሦስተኛ ወገን", "Third party")
                      : "—"}
                </Text>
                <Text style={[styles.td, styles.colPlate]}>{r.plateNo || "—"}</Text>
                <Text style={[styles.td, styles.colVeh]}>
                  {[r.vehicleType, r.model, r.manufactureYear]
                    .filter(Boolean)
                    .join(" ") || "—"}
                </Text>
                <Text style={[styles.td, styles.colChassis, styles.tdMut]}>
                  {r.chassisNo || "—"}
                </Text>
                <Text style={[styles.td, styles.colSurv]}>
                  {r.surveyorName || "—"}
                </Text>
                <Text style={[styles.td, styles.colCounts]}>
                  {r.replaceCount}/{r.repairCount}/{r.salvageCount}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Optional itemized parts breakdown */}
        {filters.includeItems && data.rows.length > 0 && (
          <View>
            <Text style={styles.sectionHeading}>
              {tr(
                "የእቃዎች ዝርዝር (Parts Breakdown)",
                "Itemized Parts Breakdown",
              )}
            </Text>
            {data.rows.map((r) => (
              <View key={`items-${r.id}`} style={styles.breakdownReport}>
                <View style={styles.breakdownHead} wrap={false}>
                  <Text style={styles.breakdownTitle}>
                    {r.reportNo} · {r.plateNo || "—"} ({r.branchCode})
                  </Text>
                  <Text style={styles.breakdownSub}>
                    {r.reportDate} · {r.surveyorName} ·{" "}
                    {tr("መተኪያ", "Replace")}: {r.replaceCount} |{" "}
                    {tr("ጥገና", "Repair")}: {r.repairCount}
                  </Text>
                </View>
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
                      <Text style={[styles.td, { width: "5%", textAlign: "right" }]}>
                        {it.position}
                      </Text>
                      <Text
                        style={[
                          styles.td,
                          {
                            width: "10%",
                            fontWeight: 700,
                            color: it.action === "replace" ? "#dc2626" : "#2563eb",
                          },
                        ]}
                      >
                        {it.action === "replace"
                          ? tr("መተኪያ", "Replace")
                          : tr("ጥገና", "Repair")}
                      </Text>
                      <Text style={[styles.td, { width: "36%" }]}>
                        {[it.nameAm, it.nameEn].filter(Boolean).join(" / ") || "—"}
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
                      <Text style={[styles.td, { width: "9%" }]}>
                        {it.isRecovery ? tr("ቅሪት", "Salvage") : "—"}
                      </Text>
                      <Text style={[styles.td, styles.tdMut, { width: "24%" }]}>
                        {it.remark || "—"}
                      </Text>
                    </View>
                  ))
                )}
              </View>
            ))}
          </View>
        )}

        {/* Fixed footer with page numbers */}
        <View style={styles.footer} fixed>
          <Text>Awash Insurance · Motor Damage Survey System</Text>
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
