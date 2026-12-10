import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
  Image,
  Svg,
  Path,
} from "@react-pdf/renderer";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Messages } from "@/lib/i18n";
import type { ReportItem, SurveyReport } from "~db/schema";
import { formatDate } from "@/lib/format";
import {
  REPORT_STAMP_SPEC,
  formatItemConditionMeta,
  pairReportItems,
} from "@/lib/report-pagination";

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

if (!existsSync(FONT_REGULAR)) {
  throw new Error(
    `Ethiopic font missing at ${FONT_REGULAR}. ` +
      `Download NotoSansEthiopic-Regular.ttf into public/fonts/.`,
  );
}

const FONT_KEY = "__awash_ethiopic_font_registered__";
if (!(globalThis as any)[FONT_KEY]) {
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
const STAMP_KEY = "__awash_stamp_data_url__";

function loadImageAsDataUrl(candidates: string[]): string | null {
  for (const path of candidates) {
    if (!existsSync(path)) continue;
    try {
      const buf = readFileSync(path);
      if (buf.length < 4) continue;
      const isPng =
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
      if (!isPng && !isJpeg) continue;
      const mime = isPng ? "image/png" : "image/jpeg";
      return `data:${mime};base64,${buf.toString("base64")}`;
    } catch {
      // try next
    }
  }
  return null;
}

const LOGO_DATA_URL: string | null =
  (globalThis as any)[LOGO_KEY] ??
  ((globalThis as any)[LOGO_KEY] = loadImageAsDataUrl([
    join(process.cwd(), "public", "logo.jpg"),
    join(process.cwd(), "public", "logo.jpeg"),
    join(process.cwd(), "public", "logo.png"),
  ]));

const STAMP_DATA_URL: string | null =
  (globalThis as any)[STAMP_KEY] ??
  ((globalThis as any)[STAMP_KEY] = loadImageAsDataUrl([
    join(process.cwd(), "public", "stamp.png"),
  ]));

const S = StyleSheet.create({
  page: {
    paddingTop: "9mm",
    paddingBottom: "11mm",
    paddingHorizontal: "11mm",
    fontSize: 9,
    fontFamily: "Ethiopic",
    position: "relative",
  },
  logo: {
    height: "22mm",
    alignSelf: "center",
    objectFit: "contain",
    marginBottom: "1.5mm",
  },
  title: {
    fontSize: 13.5,
    fontWeight: 700,
    textAlign: "center",
    marginBottom: "2mm",
  },
  head: {
    flexDirection: "row",
    marginBottom: "2mm",
  },
  col: {
    flex: 1,
    paddingRight: "5mm",
  },
  covRow: {
    flexDirection: "row",
    alignItems: "center",
    height: "5.8mm",
    marginBottom: "1mm",
  },
  covItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: "4mm",
  },
  covLabel: {
    fontWeight: 700,
    fontSize: 9.5,
    marginRight: "1.5mm",
  },
  box: {
    width: "9mm",
    height: "4.6mm",
    borderWidth: 0.5,
    borderColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  check: {
    width: "4mm",
    height: "4mm",
  },
  field: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: "5.8mm",
  },
  label: {
    fontWeight: 700,
    paddingRight: "2mm",
  },
  line: {
    flex: 1,
    borderBottomWidth: 0.4,
    borderBottomColor: "#000",
    minHeight: "4mm",
    fontSize: 8.5,
  },
  table: {
    flexDirection: "column",
  },
  thead: {
    flexDirection: "row",
    borderTopWidth: 0.5,
    borderBottomWidth: 0.5,
    borderLeftWidth: 0.5,
    borderRightWidth: 0.5,
    borderColor: "#000",
    backgroundColor: "#f3f3f3",
  },
  th: {
    padding: 4,
    fontSize: 10,
    fontWeight: 700,
    textAlign: "center",
  },
  thNo: {
    width: "10mm",
    borderRightWidth: 0.4,
    borderColor: "#000",
  },
  thPart: {
    flex: 1,
  },
  thPartBordered: {
    flex: 1,
    borderRightWidth: 0.4,
    borderColor: "#000",
  },
  tbodyRow: {
    flexDirection: "row",
    borderLeftWidth: 0.5,
    borderRightWidth: 0.5,
    borderBottomWidth: 0.35,
    borderColor: "#000",
    minHeight: "7.05mm",
  },
  tbodyRowLast: {
    borderBottomWidth: 0.5,
  },
  tdNo: {
    width: "10mm",
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: 0.3,
    borderColor: "#000",
  },
  tdNoMid: {
    width: "10mm",
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: 0.3,
    borderColor: "#000",
  },
  tdPart: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: "1.5mm",
    paddingVertical: "1mm",
  },
  tdPartBordered: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: "1.5mm",
    paddingVertical: "1mm",
    borderRightWidth: 0.3,
    borderColor: "#000",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    flexWrap: "wrap",
  },
  tdAm: {
    fontSize: 10,
    fontWeight: 700,
    marginRight: 4,
  },
  tdEn: {
    fontSize: 8.5,
    color: "#000",
    fontWeight: 700,
    paddingBottom: 0.8,
  },
  tdRemark: {
    fontSize: 7,
    color: "#000",
    marginTop: 1,
    flexWrap: "wrap",
  },
  tdMeta: {
    fontSize: 6.5,
    color: "#444",
    marginTop: 1,
    letterSpacing: 0.2,
    fontWeight: 700,
  },
  notes: {
    marginTop: "3mm",
    fontSize: 8.6,
    lineHeight: 1.35,
  },
  notesTtl: {
    fontSize: 9.5,
    fontWeight: 700,
    textDecoration: "underline",
    marginBottom: "1mm",
  },
  noteItem: {
    flexDirection: "row",
    marginBottom: "0.6mm",
  },
  noteNum: {
    width: "4mm",
    fontFamily: "Helvetica",
  },
  noteBody: {
    flex: 1,
  },
  footerLeft: {
    position: "absolute",
    bottom: "4.5mm",
    left: "11mm",
    fontSize: 7.5,
    fontFamily: "Helvetica",
    color: "#475569",
  },
  pageNo: {
    position: "absolute",
    bottom: "4.5mm",
    right: "11mm",
    fontSize: 8,
    color: "#444",
  },
  stampWrap: {
    position: "absolute",
    bottom: `${REPORT_STAMP_SPEC.bottomMm}mm`,
    right: `${REPORT_STAMP_SPEC.rightMm}mm`,
    width: `${REPORT_STAMP_SPEC.widthMm}mm`,
    height: `${REPORT_STAMP_SPEC.heightMm}mm`,
    alignItems: "center",
    justifyContent: "center",
    transform: `rotate(${REPORT_STAMP_SPEC.rotateDeg}deg)`,
  },
  stampImage: {
    width: `${REPORT_STAMP_SPEC.widthMm}mm`,
    height: `${REPORT_STAMP_SPEC.heightMm}mm`,
    objectFit: "contain",
    opacity: REPORT_STAMP_SPEC.opacity,
  },
  verifyRow: {
    marginTop: "2.5mm",
    paddingTop: "1.5mm",
    borderTopWidth: 0.4,
    borderTopColor: "#cbd5e1",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  verifyLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  verifyQr: {
    width: "14mm",
    height: "14mm",
    marginRight: "2.5mm",
  },
  verifyTextTitle: {
    fontSize: 7.5,
    fontWeight: 700,
    color: "#05379a",
  },
  verifyTextSub: {
    fontSize: 6.5,
    color: "#475569",
    fontFamily: "Helvetica",
    marginTop: 1,
  },
});

export function SurveyReportPdf({
  messages,
  report,
  branchName,
  items,
  verification,
}: {
  locale: string;
  messages: Messages;
  report: SurveyReport;
  branchName?: string | null;
  items: ReportItem[];
  finalizedByName?: string | null;
  verification?: { qrDataUrl: string; sig: string } | null;
}) {
  const { rows, recoveryNumbers: recNums } = pairReportItems(items);

  const isFull = report.coverage === "comprehensive";
  const isThird = report.coverage === "third_party";
  const isFinalized = report.status === "finalized";
  const hasRevision = (report.revisionNo ?? 0) > 0;

  return (
    <Document title={report.reportNo ?? "Draft"} author="Awash Insurance">
      <Page size="A4" style={S.page} wrap>
        {/* Fixed overlays rendered on every physical page behind table content */}
        {isFinalized && <Stamp />}
        {report.status === "void" && <VoidMark />}

        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        {LOGO_DATA_URL && <Image src={LOGO_DATA_URL} style={S.logo} />}

        <Text style={S.title}>
          በአደጋ የተጎዱ ተሽከርካሪዎች የአካል ጉዳት ዝርዝር መግለጫ
        </Text>

        <View style={S.head}>
          <View style={S.col}>
            <View style={S.covRow}>
              <View style={S.covItem}>
                <Text style={S.covLabel}>ሙሉ ኢንሹራንስ</Text>
                <Box checked={isFull} />
              </View>
              <View style={[S.covItem, { marginRight: 0 }]}>
                <Text style={S.covLabel}>ሦስተኛ ወገን</Text>
                <Box checked={isThird} />
              </View>
            </View>
            <Field label="የተሽከርካሪ ዓይነት" value={report.vehicleType} />
            <Field label="የሠሌዳ ቁጥር" value={report.plateNo} />
            <Field
              label="የተሠራበት ዓ.ም"
              value={report.manufactureYear?.toString() ?? ""}
            />
          </View>
          <View style={S.col}>
            <Field label="ቀን" value={formatDate(report.reportDate)} />
            <Field
              label="ቅርንጫፍ"
              value={branchName || String(report.branchId)}
            />
            <Field label="የሞተር ቁጥር" value={report.engineNo} />
            <Field label="የሻንሲ ቁጥር" value={report.chassisNo} />
            <Field label="ሞዴል" value={report.model} />
          </View>
        </View>

        <View style={S.table}>
          <View style={S.thead} fixed>
            <Text style={[S.th, S.thNo]}>ተ.ቁ</Text>
            <Text style={[S.th, S.thPartBordered]}>የሚለወጡ እቃዎች ዝርዝር</Text>
            <Text style={[S.th, S.thNo]}>ተ.ቁ</Text>
            <Text style={[S.th, S.thPart]}>የሚስተካከሉ እቃዎች ዝርዝር</Text>
          </View>

          {rows.map((row, idx) => {
            const a = row.replace;
            const b = row.repair;
            const aMeta = formatItemConditionMeta(a);
            const bMeta = formatItemConditionMeta(b);
            const isLastRow = idx === rows.length - 1;

            return (
              <View
                key={row.serial}
                style={isLastRow ? [S.tbodyRow, S.tbodyRowLast] : S.tbodyRow}
                wrap={false}
              >
                <View style={S.tdNo}>
                  <Text>{a ? row.serial : ""}</Text>
                </View>
                <View style={S.tdPartBordered}>
                  {a && (
                    <>
                      <View style={S.nameRow}>
                        <Text style={S.tdAm}>{a.names.am}</Text>
                        <Text style={S.tdEn}> / {a.names.en}</Text>
                      </View>
                      {a.remark ? (
                        <Text style={S.tdRemark}>{a.remark}</Text>
                      ) : null}
                      {aMeta ? <Text style={S.tdMeta}>{aMeta}</Text> : null}
                    </>
                  )}
                </View>
                <View style={S.tdNoMid}>
                  <Text>{b ? row.serial : ""}</Text>
                </View>
                <View style={S.tdPart}>
                  {b && (
                    <>
                      <View style={S.nameRow}>
                        <Text style={S.tdAm}>{b.names.am}</Text>
                        <Text style={S.tdEn}> / {b.names.en}</Text>
                      </View>
                      {b.remark ? (
                        <Text style={S.tdRemark}>{b.remark}</Text>
                      ) : null}
                      {bMeta ? <Text style={S.tdMeta}>{bMeta}</Text> : null}
                    </>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        <View wrap={false}>
          <View style={S.notes}>
            <Text style={S.notesTtl}>ማሳሰቢያ</Text>
            <Note n={1}>{messages.notes.n1}</Note>
            <Note n={2}>{messages.notes.n2}</Note>
            <Note n={3}>{messages.notes.n3}</Note>
            <View style={S.noteItem}>
              <Text style={S.noteNum}>4.</Text>
              <Text style={S.noteBody}>
                {messages.notes.n4Prefix}{" "}
                <Text style={{ textDecoration: "underline" }}>
                  {recNums || " ".repeat(30)}
                </Text>{" "}
                {messages.notes.n4Suffix}
              </Text>
            </View>
            <Note n={5}>{messages.notes.n5}</Note>
          </View>

          {verification?.qrDataUrl && (
            <View style={S.verifyRow}>
              <View style={S.verifyLeft}>
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                <Image src={verification.qrDataUrl} style={S.verifyQr} />
                <View>
                  <Text style={S.verifyTextTitle}>
                    Awash Insurance S.C. · Digital Verification
                  </Text>
                  <Text style={S.verifyTextSub}>
                    Scan QR code to verify document authenticity · Ref:{" "}
                    {report.reportNo ?? report.id.slice(0, 8)} · Sig:{" "}
                    {verification.sig.slice(0, 12).toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>
          )}
        </View>

        <Text
          fixed
          style={S.footerLeft}
          render={({ totalPages }) =>
            totalPages > 1 || hasRevision
              ? `Awash Insurance S.C. · ${report.reportNo ?? "Draft"}${
                  report.plateNo ? ` · ${report.plateNo}` : ""
                }`
              : ""
          }
        />

        <Text
          fixed
          style={S.pageNo}
          render={({ pageNumber, totalPages }) => {
            const rev = hasRevision
              ? `${report.reportNo ?? "Draft"} · Rev. #${report.revisionNo}`
              : "";
            const pg =
              totalPages > 1 ? `ገጽ ${pageNumber} / ${totalPages}` : "";
            if (rev && pg) return `${rev}   ${pg}`;
            return rev || pg;
          }}
        />
      </Page>
    </Document>
  );
}

function Stamp() {
  if (!STAMP_DATA_URL) return null;
  return (
    <View style={S.stampWrap} fixed>
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <Image src={STAMP_DATA_URL} style={S.stampImage} />
    </View>
  );
}

function VoidMark() {
  return (
    <View
      fixed
      style={{
        position: "absolute",
        top: 300,
        left: 70,
        width: 460,
        alignItems: "center",
        transform: "rotate(-28deg)",
        opacity: 0.2,
      }}
    >
      <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 130, color: "#dc2626" }}>VOID</Text>
      <Text style={{ fontFamily: "Ethiopic", fontWeight: 700, fontSize: 40, color: "#dc2626" }}>ተሰርዟል</Text>
    </View>
  );
}

function Field({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <View style={S.field}>
      <Text style={S.label}>{label}</Text>
      <Text style={S.line}>{value ?? ""}</Text>
    </View>
  );
}

function Box({ checked }: { checked: boolean }) {
  return (
    <View style={S.box}>
      {checked && (
        <Svg viewBox="0 0 16 16" style={S.check}>
          <Path
            d="M3 8.5 L6.5 12 L13 4"
            stroke="#000"
            strokeWidth={2.5}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}
    </View>
  );
}

function Note({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <View style={S.noteItem}>
      <Text style={S.noteNum}>{n}.</Text>
      <Text style={S.noteBody}>{children}</Text>
    </View>
  );
}