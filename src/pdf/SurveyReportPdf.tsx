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

// Maximum rows per page is strictly 20
const ROWS_PER_PAGE = 20;

const S = StyleSheet.create({
  page: {
    // Increased paddingTop to clear the fixed header completely on all pages
    paddingTop: "65mm", 
    paddingBottom: "8mm",
    paddingHorizontal: "11mm",
    fontSize: 9,
    fontFamily: "Ethiopic",
    position: "relative",
  },
  headerWrap: {
    position: "absolute",
    top: "9mm",
    left: "11mm",
    right: "11mm",
  },
  logo: {
    height: "22mm",
    alignSelf: "center",
    objectFit: "contain",
    marginBottom: "1.5mm",
  },
  title: {
    fontSize: 15, // Increased font size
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
    fontSize: 10.5, // Increased font size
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
    fontSize: 10, // Increased font size
  },
  line: {
    flex: 1,
    borderBottomWidth: 0.4,
    borderBottomColor: "#000",
    minHeight: "4mm",
    fontSize: 9.5, // Increased font size
  },
  
  // WRAPPER FOR THE TABLE
  tableWrapper: {
    position: "relative",
  },
  table: {
    borderWidth: 0.5,
    borderColor: "#000",
    flexDirection: "column",
  },
  thead: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderColor: "#000",
    backgroundColor: "#f3f3f3",
  },
  th: {
    padding: 5, 
    fontSize: 11, // Increased font size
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
    borderBottomWidth: 0.3,
    borderColor: "#000",
    minHeight: "6.8mm", 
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
    paddingHorizontal: "1mm",
  },
  tdPartBordered: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: "1mm",
    borderRightWidth: 0.3,
    borderColor: "#000",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    flexWrap: "wrap",
  },
  tdAm: {
    fontSize: 11, // Increased font size
    fontWeight: 700,
    marginRight: 4,
  },
  tdEn: {
    fontSize: 9, // Increased font size
    color: "#000", 
    fontWeight: 700, 
    paddingBottom: 0.8,
  },
  tdRemark: {
    fontSize: 7.5, // Increased font size
    color: "#000",
    marginTop: 0.5,
  },
  tdMeta: {
    fontSize: 7, // Increased font size
    color: "#444",
    marginTop: 0.5,
    letterSpacing: 0.2,
    fontWeight: 700,
  },
  notes: {
    // Added a large top margin to push the notice down below the stamp
    marginTop: "50mm", 
    fontSize: 9.5, 
    lineHeight: 1.4,
    paddingRight: "55mm", // Prevents text from going under the stamp
  },
  notesTtl: {
    fontSize: 10.5, 
    fontWeight: 700,
    textDecoration: "underline",
    marginBottom: "1.5mm",
  },
  noteItem: {
    flexDirection: "row",
    marginBottom: "1mm",
  },
  noteNum: {
    width: "4mm",
    fontFamily: "Helvetica",
  },
  noteBody: {
    flex: 1,
  },
  pageNo: {
    position: "absolute",
    bottom: "4mm",
    right: "11mm",
    fontSize: 8,
    color: "#444",
  },
  
  // STAMP POSITIONING
  stampWrap: {
    position: "absolute",
    top: "100%",         // Start exactly at the bottom edge of the table
    marginTop: "2mm",    // Sit in the white space below the last row
    right: "5mm",        
    width: "45mm",
    height: "45mm",
    transform: "rotate(-12deg)",
    opacity: 0.85,
    zIndex: 10,
  },
  stampImage: {
    width: "45mm",
    height: "45mm",
    objectFit: "contain",
  },
});

export function SurveyReportPdf({
  locale: _locale,
  messages,
  report,
  branchName,
  items,
  finalizedByName,
}: {
  locale: string;
  messages: Messages;
  report: SurveyReport;
  branchName?: string | null;
  items: ReportItem[];
  finalizedByName?: string | null;
}) {
  const replaces = items.filter((i) => i.action === "replace");
  const repairs = items.filter((i) => i.action === "repair");
  
  const totalItems = Math.max(replaces.length, repairs.length);
  const totalPages = Math.max(1, Math.ceil(totalItems / ROWS_PER_PAGE));

  const recNums = replaces
    .map((x, i) => (x.isRecovery ? i + 1 : null))
    .filter(Boolean)
    .join(", ");

  const isFull = report.coverage === "comprehensive";
  const isThird = report.coverage === "third_party";
  const isFinalized = report.status === "finalized";

  return (
    <Document title={report.reportNo ?? "Draft"} author="Awash Insurance">
      {Array.from({ length: totalPages }).map((_, p) => {
        const isLast = p === totalPages - 1;
        
        // Calculate exact number of rows to render for this page
        const startIndex = p * ROWS_PER_PAGE;
        const remainingItems = totalItems - startIndex;
        const rowsToRender = Math.min(ROWS_PER_PAGE, Math.max(1, remainingItems));

        return (
          <Page key={p} size="A4" style={S.page}>
            {/* 1. Header (Fixed on every page) */}
            <View fixed style={S.headerWrap}>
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
                  <Field label="የተሠራበት ዓ.ም" value={report.manufactureYear?.toString() ?? ""} />
                </View>
                <View style={S.col}>
                  <Field label="ቀን" value={report.reportDate} />
                  <Field label="ቅርንጫፍ" value={branchName || String(report.branchId)} />
                  <Field label="የሞተር ቁጥር" value={report.engineNo} />
                  <Field label="የሻንሲ ቁጥር" value={report.chassisNo} />
                  <Field label="ሞዴል" value={report.model} />
                </View>
<<<<<<< HEAD
=======
                {/* FIX: Corrected typos in labels */}
                <Field label="የተሽከርካሪ ዓይነት" value={report.vehicleType} />
                <Field label="የሠሌዳ ቁጥር" value={report.plateNo} />
                <Field
                  label="የተሠራበት ዓ.ም"
                  value={report.manufactureYear?.toString() ?? ""}
                />
              </View>
              <View style={S.col}>
                <Field label="ቀን" value={report.reportDate} />
                {/* FIX: Corrected typo ቅርጣጫር -> ቅርንጫፍ and use branchName */}
                <Field label="ቅርንጫፍ" value={branchName || String(report.branchId)} />
                <Field label="የሞተር ቁጥር" value={report.engineNo} />
                <Field label="የሻንሲ ቁጥር" value={report.chassisNo} />
                <Field label="ሞዴል" value={report.model} />
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
              </View>
            </View>

            {/* 2. Table Wrapper (contains table and stamp) */}
            <View style={S.tableWrapper}>
              <View style={S.table}>
                <View style={S.thead}>
                  <Text style={[S.th, S.thNo]}>ተ.ቁ</Text>
                  <Text style={[S.th, S.thPartBordered]}>የሚለወጡ እቃዎች ዝርዝር</Text>
                  <Text style={[S.th, S.thNo]}>ተ.ቁ</Text>
                  <Text style={[S.th, S.thPart]}>የሚስተካከሉ እቃዎች ዝርዝር</Text>
                </View>

                {Array.from({ length: rowsToRender }).map((_, r) => {
                  const i = startIndex + r;
                  const a = replaces[i];
                  const b = repairs[i];
                  const aMeta = conditionMeta(a);
                  const bMeta = conditionMeta(b);
                  return (
                    <View key={r} style={S.tbodyRow} wrap={false}>
                      <View style={S.tdNo}>
                        <Text>{a ? i + 1 : ""}</Text>
                      </View>
                      <View style={S.tdPartBordered}>
                        {a && (
                          <>
                            <View style={S.nameRow}>
                              <Text style={S.tdAm}>{a.names.am}</Text>
                              <Text style={S.tdEn}> / {a.names.en}</Text>
                            </View>
                            {a.remark && <Text style={S.tdRemark}>{a.remark}</Text>}
                            {aMeta ? <Text style={S.tdMeta}>{aMeta}</Text> : null}
                          </>
                        )}
                      </View>
                      <View style={S.tdNoMid}>
                        <Text>{b ? i + 1 : ""}</Text>
                      </View>
                      <View style={S.tdPart}>
                        {b && (
                          <>
                            <View style={S.nameRow}>
                              <Text style={S.tdAm}>{b.names.am}</Text>
                              <Text style={S.tdEn}> / {b.names.en}</Text>
                            </View>
                            {b.remark && <Text style={S.tdRemark}>{b.remark}</Text>}
                            {bMeta ? <Text style={S.tdMeta}>{bMeta}</Text> : null}
                          </>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Stamp attached to the bottom of the table */}
              {isFinalized && (
                <View style={S.stampWrap}>
                  <Image src={STAMP_DATA_URL} style={S.stampImage} />
                </View>
              )}
            </View>

            {/* 3. Notice (Last page only, pushed down to avoid stamp) */}
            {isLast && (
              <View style={S.notes} wrap={false}>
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
            )}

            {totalPages > 1 && (
              <Text style={S.pageNo} fixed>
                ገጽ {p + 1} / {totalPages}
              </Text>
            )}
          </Page>
        );
      })}
    </Document>
  );
}

function conditionMeta(item: ReportItem | undefined): string {
  if (!item) return "";
  const parts: string[] = [];

  if (item.condition === "new") parts.push("አዲስ / New");
  else if (item.condition === "used") parts.push("ያገለገለ / Used");

  if (item.origin === "genuine") parts.push("ኦሪጅናል / Genuine");
  else if (item.origin === "local") parts.push("ሎካል / Local");

  return parts.join("  ·  ");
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