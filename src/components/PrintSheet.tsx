import { Check } from "lucide-react";
import type { Messages } from "@/lib/i18n";
import type { ReportItem, SurveyReport } from "~db/schema";
import { formatDate } from "@/lib/format";
import {
  REPORT_STAMP_SPEC,
  formatItemConditionMeta,
  paginatePrintRows,
  pairReportItems,
} from "@/lib/report-pagination";

export function PrintSheet({
  locale,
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
  verification?: { qrDataUrl: string; verifyUrl: string; sig: string } | null;
}) {
  const { replaces, repairs, rows, recoveryNumbers: recNums } =
    pairReportItems(items);
  const salvageCount = replaces.filter((i) => i.isRecovery).length;
  const pageSlices = paginatePrintRows(rows, {
    hasVerification: Boolean(verification?.qrDataUrl),
  });
  const totalPages = pageSlices.length;

  const isFull = report.coverage === "comprehensive";
  const isThird = report.coverage === "third_party";
  const isFinalized = report.status === "finalized";
  const isAm = locale === "am";

  const statusText =
    report.status === "finalized"
      ? isAm
        ? "የተጠናቀቀ · Finalized"
        : "Finalized"
      : report.status === "void"
        ? isAm
          ? "የተሰረዘ · Void"
          : "Void"
        : isAm
          ? "ረቂቅ · Draft"
          : "Draft";

  return (
    <div className="space-y-4 print:space-y-0">
      {pageSlices.map((slice) => {
        const p = slice.pageIndex;
        const isFirst = slice.isFirst;
        const isLast = slice.isLast;
        return (
          <section
            key={p}
            className="page relative mx-auto mb-4 flex flex-col bg-white text-[#0f172a] shadow-[var(--shadow-sm)] print:mb-0 print:shadow-none"
            style={{
              width: "210mm",
              minHeight: "296mm",
              padding: "9mm 10mm 8mm",
              pageBreakAfter: isLast ? "auto" : "always",
            }}
          >
            {isFinalized && <Stamp />}

            {report.status === "void" && (
              <div
                className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center"
                style={{ transform: "rotate(-28deg)", opacity: 0.16, color: "#dc2626" }}
                aria-hidden
              >
                <div style={{ fontSize: "120pt", fontWeight: 800, lineHeight: 1 }}>
                  VOID
                </div>
                <div style={{ fontSize: "36pt", fontWeight: 700 }}>ተሰርዟል</div>
              </div>
            )}

            {isFirst ? (
              <>
                {/* 3-Zone Corporate Grid Header */}
                <header className="grid grid-cols-[26mm_1fr_48mm] items-center gap-[3mm] border-b-[0.5mm] border-[#233e90] pb-[2.5mm]">
                  <div className="flex h-[17mm] items-center justify-start">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/logo.jpg"
                      alt="Awash Insurance S.C."
                      className="h-full w-auto object-contain"
                    />
                  </div>

                  <div className="text-center">
                    <div className="text-[10pt] font-bold tracking-tight text-[#233e90]">
                      አዋሽ ኢንሹራንስ አ.ማ. · Awash Insurance S.C.
                    </div>
                    <h1 className="mt-[0.5mm] text-[12pt] font-bold leading-tight text-[#0f172a]">
                      በአደጋ የተጎዱ ተሽከርካሪዎች የአካል ጉዳት ዝርዝር መግለጫ
                    </h1>
                    <div className="text-[7.8pt] font-medium text-[#475569]">
                      Motor Vehicle Accident Damage Assessment Sheet
                    </div>
                  </div>

                  <div className="grid grid-cols-[auto_1fr] gap-x-[2mm] gap-y-[0.8mm] rounded-[1.2mm] border border-[#cbd5e1] bg-[#f8fafc] px-[2.5mm] py-[1.6mm] text-[7.5pt]">
                    <span className="font-semibold text-[#64748b]">Report No.</span>
                    <span className="text-right font-mono font-bold tabular-nums text-[#233e90]">
                      {report.reportNo ?? "DRAFT"}
                      {(report.revisionNo ?? 0) > 0 ? ` · Rev.${report.revisionNo}` : ""}
                    </span>
                    <span className="font-semibold text-[#64748b]">Date</span>
                    <span className="text-right font-mono font-medium tabular-nums text-[#0f172a]">
                      {formatDate(report.reportDate)}
                    </span>
                    <span className="font-semibold text-[#64748b]">Status</span>
                    <span
                      className={`text-right font-semibold ${
                        report.status === "finalized"
                          ? "text-[#15803d]"
                          : report.status === "void"
                            ? "text-[#dc2626]"
                            : "text-[#b45309]"
                      }`}
                    >
                      {statusText}
                    </span>
                  </div>
                </header>

                {/* Structured Vehicle & Policy Metadata Grid */}
                <div className="mt-[2.5mm] grid grid-cols-12 overflow-hidden rounded-[1.2mm] border border-[#cbd5e1] text-[8.4pt]">
                  {/* Row 1 */}
                  <div className="col-span-2 flex items-center border-b border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    የሽፋን ዓይነት
                  </div>
                  <div className="col-span-4 flex items-center gap-[3.5mm] border-b border-r border-[#cbd5e1] bg-white px-[2mm] py-[1.2mm]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#0f172a]">
                      <Box checked={isFull} />
                      <span className="whitespace-nowrap">ሙሉ ኢንሹራንስ</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#0f172a]">
                      <Box checked={isThird} />
                      <span className="whitespace-nowrap">ሦስተኛ ወገን</span>
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center border-b border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    ቀን · Date
                  </div>
                  <div className="col-span-4 flex items-center border-b border-[#e2e8f0] bg-white px-[2mm] py-[1.2mm] font-mono tabular-nums text-[#0f172a]">
                    {formatDate(report.reportDate) || "—"}
                  </div>

                  {/* Row 2 */}
                  <div className="col-span-2 flex items-center border-b border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    የተሽከርካሪ ዓይነት
                  </div>
                  <div className="col-span-4 flex items-center border-b border-r border-[#cbd5e1] bg-white px-[2mm] py-[1.2mm] font-medium text-[#0f172a]">
                    {report.vehicleType || "—"}
                  </div>
                  <div className="col-span-2 flex items-center border-b border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    ቅርንጫፍ · Branch
                  </div>
                  <div className="col-span-4 flex items-center border-b border-[#e2e8f0] bg-white px-[2mm] py-[1.2mm] font-medium text-[#0f172a]">
                    {branchName || String(report.branchId)}
                  </div>

                  {/* Row 3 */}
                  <div className="col-span-2 flex items-center border-b border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    የሠሌዳ ቁጥር
                  </div>
                  <div className="col-span-4 flex items-center border-b border-r border-[#cbd5e1] bg-white px-[2mm] py-[1.2mm] font-mono font-bold text-[#0f172a]">
                    {report.plateNo || "—"}
                  </div>
                  <div className="col-span-2 flex items-center border-b border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    የሻንሲ ቁጥር
                  </div>
                  <div className="col-span-4 flex items-center border-b border-[#e2e8f0] bg-white px-[2mm] py-[1.2mm] font-mono text-[8pt] text-[#0f172a]">
                    {report.chassisNo || "—"}
                  </div>

                  {/* Row 4 */}
                  <div className="col-span-2 flex items-center border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    ሞዴል / ዓ.ም
                  </div>
                  <div className="col-span-4 flex items-center gap-2 border-r border-[#cbd5e1] bg-white px-[2mm] py-[1.2mm] text-[#0f172a]">
                    <span className="font-medium">{report.model || "—"}</span>
                    {report.manufactureYear && (
                      <span className="font-mono text-[#475569] tabular-nums">
                        · {report.manufactureYear}
                      </span>
                    )}
                  </div>
                  <div className="col-span-2 flex items-center border-r border-[#e2e8f0] bg-[#f8fafc] px-[2mm] py-[1.2mm] font-semibold text-[#334155]">
                    የሞተር ቁጥር
                  </div>
                  <div className="col-span-4 flex items-center bg-white px-[2mm] py-[1.2mm] font-mono text-[8pt] text-[#0f172a]">
                    {report.engineNo || "—"}
                  </div>
                </div>

                {/* Color-Coded Summary Metrics Grid */}
                <div className="mt-[2mm] grid grid-cols-4 divide-x divide-[#cbd5e1] overflow-hidden rounded-[1.2mm] border border-[#cbd5e1] text-[7.8pt]">
                  <div className="flex items-center justify-between bg-[#fef2f2]/70 px-[2.5mm] py-[1.1mm]">
                    <span className="font-semibold text-[#991b1b]">
                      የሚለወጡ · Replaced
                    </span>
                    <span className="font-mono text-[9pt] font-bold tabular-nums text-[#dc2626]">
                      {replaces.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-[#eef4fc]/80 px-[2.5mm] py-[1.1mm]">
                    <span className="font-semibold text-[#05379a]">
                      የሚስተካከሉ · Repaired
                    </span>
                    <span className="font-mono text-[9pt] font-bold tabular-nums text-[#233e90]">
                      {repairs.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-[#fffbeb]/80 px-[2.5mm] py-[1.1mm]">
                    <span className="font-semibold text-[#92400e]">
                      ቅሪት · Salvage
                    </span>
                    <span className="font-mono text-[9pt] font-bold tabular-nums text-[#b45309]">
                      {salvageCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-[#f8fafc] px-[2.5mm] py-[1.1mm]">
                    <span className="font-semibold text-[#334155]">
                      ጠቅላላ · Total Parts
                    </span>
                    <span className="font-mono text-[9pt] font-bold tabular-nums text-[#0f172a]">
                      {replaces.length + repairs.length}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <header className="flex items-center justify-between border-b-[0.45mm] border-[#233e90] pb-[1.8mm] text-[7.8pt]">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#233e90]">
                    Awash Insurance S.C.
                  </span>
                  <span className="text-[#94a3b8]">·</span>
                  <span className="font-mono font-bold text-[#0f172a]">
                    {report.reportNo ?? "DRAFT"}
                  </span>
                  <span className="text-[#94a3b8]">·</span>
                  <span className="font-mono font-semibold text-[#334155]">
                    {report.plateNo || "—"}
                  </span>
                  {report.vehicleType && (
                    <>
                      <span className="text-[#94a3b8]">·</span>
                      <span className="text-[#475569]">{report.vehicleType}</span>
                    </>
                  )}
                </div>
                <div className="font-mono text-[7.5pt] text-[#475569]">
                  {branchName || String(report.branchId)} · ገጽ {p + 1} /{" "}
                  {totalPages}
                </div>
              </header>
            )}

            {/* Dual-Category Parts Grid (Replaced vs Repaired) */}
            <div className="mt-[2mm] flex-1 overflow-hidden rounded-[1.2mm] border border-[#94a3b8]">
              {/* Grid Header Row */}
              <div className="grid grid-cols-[9mm_minmax(0,1fr)_9mm_minmax(0,1fr)] border-b-[0.45mm] border-[#64748b] text-[8.8pt] font-bold">
                <div className="flex items-center justify-center border-r border-[#fecaca] bg-[#fef2f2] py-[1.6mm] text-[#991b1b]">
                  ተ.ቁ
                </div>
                <div className="flex items-center justify-between bg-[#fef2f2] px-[2mm] py-[1.6mm] text-[#991b1b]">
                  <span>የሚለወጡ እቃዎች ዝርዝር</span>
                  <span className="text-[7.2pt] font-semibold uppercase tracking-wide text-[#dc2626]">
                    Replaced
                  </span>
                </div>
                <div className="flex items-center justify-center border-l-[0.45mm] border-r border-l-[#64748b] border-r-[#b8ccf0] bg-[#eef4fc] py-[1.6mm] text-[#05379a]">
                  ተ.ቁ
                </div>
                <div className="flex items-center justify-between bg-[#eef4fc] px-[2mm] py-[1.6mm] text-[#05379a]">
                  <span>የሚስተካከሉ እቃዎች ዝርዝር</span>
                  <span className="text-[7.2pt] font-semibold uppercase tracking-wide text-[#233e90]">
                    Repaired
                  </span>
                </div>
              </div>

              {/* Grid Body Rows */}
              <div className="divide-y divide-[#cbd5e1]">
                {slice.rows.map((row, r) => {
                  const a = row.replace;
                  const b = row.repair;
                  const aMeta = formatItemConditionMeta(a);
                  const bMeta = formatItemConditionMeta(b);
                  const isEven = r % 2 === 1;

                  return (
                    <div
                      key={row.serial}
                      className="grid min-h-[6.65mm] grid-cols-[9mm_minmax(0,1fr)_9mm_minmax(0,1fr)] items-stretch"
                    >
                      {/* Replaced Index */}
                      <div
                        className={`flex items-center justify-center border-r border-[#e2e8f0] font-mono text-[7.8pt] tabular-nums ${
                          a
                            ? "bg-[#fef2f2]/60 font-semibold text-[#b91c1c]"
                            : isEven
                              ? "bg-[#f8fafc] text-[#94a3b8]"
                              : "bg-white text-[#94a3b8]"
                        }`}
                      >
                        {a ? row.serial : ""}
                      </div>

                      {/* Replaced Item Cell */}
                      <div
                        className={`flex flex-col justify-center px-[1.8mm] py-[0.8mm] leading-tight ${
                          isEven ? "bg-[#fffafa]" : "bg-white"
                        }`}
                      >
                        {a && (
                          <>
                            <div className="flex flex-wrap items-baseline gap-x-1.5">
                              <span className="text-[9.2pt] font-semibold text-[#0f172a]">
                                {a.names.am}
                              </span>
                              <span className="text-[8.1pt] font-bold text-[#991b1b]">
                                / {a.names.en}
                              </span>
                              {a.quantity > 1 && (
                                <span className="font-mono text-[7.2pt] font-bold tabular-nums text-[#dc2626]">
                                  ×{a.quantity}
                                </span>
                              )}
                            </div>
                            {(aMeta || a.isRecovery || a.remark) && (
                              <div className="mt-[0.4mm] flex flex-wrap items-center gap-x-1.5 text-[6.7pt] text-[#475569]">
                                {aMeta && (
                                  <span className="font-semibold text-[#334155]">
                                    {aMeta}
                                  </span>
                                )}
                                {a.isRecovery && (
                                  <span className="font-bold text-[#b45309]">
                                    {aMeta ? "· " : ""}Salvage Recovery
                                  </span>
                                )}
                                {a.remark && (
                                  <span className="text-[#475569] break-words">
                                    {aMeta || a.isRecovery ? "· " : ""}
                                    {a.remark}
                                  </span>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Repaired Index */}
                      <div
                        className={`flex items-center justify-center border-l-[0.45mm] border-r border-l-[#64748b] border-r-[#e2e8f0] font-mono text-[7.8pt] tabular-nums ${
                          b
                            ? "bg-[#eef4fc]/70 font-semibold text-[#233e90]"
                            : isEven
                              ? "bg-[#f8fafc] text-[#94a3b8]"
                              : "bg-white text-[#94a3b8]"
                        }`}
                      >
                        {b ? row.serial : ""}
                      </div>

                      {/* Repaired Item Cell */}
                      <div
                        className={`flex flex-col justify-center px-[1.8mm] py-[0.8mm] leading-tight ${
                          isEven ? "bg-[#f8fbff]" : "bg-white"
                        }`}
                      >
                        {b && (
                          <>
                            <div className="flex flex-wrap items-baseline gap-x-1.5">
                              <span className="text-[9.2pt] font-semibold text-[#0f172a]">
                                {b.names.am}
                              </span>
                              <span className="text-[8.1pt] font-bold text-[#05379a]">
                                / {b.names.en}
                              </span>
                              {b.quantity > 1 && (
                                <span className="font-mono text-[7.2pt] font-bold tabular-nums text-[#233e90]">
                                  ×{b.quantity}
                                </span>
                              )}
                            </div>
                            {(bMeta || b.remark) && (
                              <div className="mt-[0.4mm] flex flex-wrap items-center gap-x-1.5 text-[6.7pt] text-[#475569]">
                                {bMeta && (
                                  <span className="font-semibold text-[#334155]">
                                    {bMeta}
                                  </span>
                                )}
                                {b.remark && (
                                  <span className="text-[#475569] break-words">
                                    {bMeta ? "· " : ""}
                                    {b.remark}
                                  </span>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Official Clauses & Salvage Reference Footer */}
            {isLast && (
              <div
                className="mt-[2.5mm] rounded-[1.2mm] border border-[#cbd5e1] bg-[#f8fafc] px-[3mm] py-[2mm] text-[8.1pt] leading-snug text-[#1e293b]"
                style={{ breakInside: "avoid", pageBreakInside: "avoid" }}
              >
                <div className="text-[8.8pt] font-bold text-[#0f172a] underline">
                  {messages.notes.title}
                </div>
                <ol className="ml-[4.5mm] mt-[1mm] list-decimal space-y-[0.5mm]">
                  <li>{messages.notes.n1}</li>
                  <li>{messages.notes.n2}</li>
                  <li>{messages.notes.n3}</li>
                  <li>
                    {messages.notes.n4Prefix}{" "}
                    <span className="font-mono font-bold text-[#92400e] underline">
                      {recNums || "\u00A0".repeat(28)}
                    </span>{" "}
                    {messages.notes.n4Suffix}
                  </li>
                  <li>{messages.notes.n5}</li>
                </ol>
              </div>
            )}

            {isLast && verification?.qrDataUrl && (
              <div
                className="mt-[2mm] flex items-center justify-between gap-3 border-t border-[#cbd5e1] pt-[1.5mm]"
                style={{ breakInside: "avoid", pageBreakInside: "avoid" }}
              >
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={verification.qrDataUrl}
                    alt="Report authenticity QR"
                    className="h-[13mm] w-[13mm] shrink-0 rounded-[0.8mm] border border-[#cbd5e1] bg-white p-[0.4mm]"
                  />
                  <div className="text-[7pt] leading-tight text-[#334155]">
                    <div className="font-bold text-[#05379a]">
                      Awash Insurance S.C. · Digital Authenticity Verification
                    </div>
                    <div className="mt-0.5 font-mono text-[6.5pt] text-[#475569]">
                      Ref: {report.reportNo ?? report.id.slice(0, 8)} · Sig:{" "}
                      {verification.sig.slice(0, 12).toUpperCase()}
                    </div>
                  </div>
                </div>
                <a
                  href={verification.verifyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="no-print font-mono text-[7pt] font-semibold text-[#05379a] underline"
                >
                  {isAm ? "ትክክለኛነትን ያረጋግጡ" : "Verify online"}
                </a>
              </div>
            )}

            {totalPages > 1 && (
              <div className="mt-[1.5mm] flex items-center justify-between text-[7.5pt] font-mono tabular-nums text-[#64748b]">
                <span>Awash Insurance S.C. · {report.reportNo ?? "DRAFT"}</span>
                <span>
                  ገጽ {p + 1} / {totalPages}
                </span>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Stamp() {
  return (
    <div
      className="pointer-events-none absolute z-10"
      style={{
        bottom: `${REPORT_STAMP_SPEC.bottomMm}mm`,
        right: `${REPORT_STAMP_SPEC.rightMm}mm`,
        width: `${REPORT_STAMP_SPEC.widthMm}mm`,
        height: `${REPORT_STAMP_SPEC.heightMm}mm`,
        transform: `rotate(${REPORT_STAMP_SPEC.rotateDeg}deg)`,
      }}
      aria-hidden
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/stamp.png"
        alt=""
        style={{
          width: `${REPORT_STAMP_SPEC.widthMm}mm`,
          height: `${REPORT_STAMP_SPEC.heightMm}mm`,
          objectFit: "contain",
          opacity: REPORT_STAMP_SPEC.opacity,
        }}
      />
    </div>
  );
}

function Box({ checked }: { checked: boolean }) {
  return (
    <span
      className={`inline-flex h-[4.2mm] w-[7.5mm] items-center justify-center border-[0.35mm] ${
        checked ? "border-[#233e90] bg-[#eef4fc]" : "border-[#334155] bg-white"
      }`}
    >
      {checked && <Check className="h-[3.3mm] w-[3.3mm] stroke-[2.75] text-[#233e90]" />}
    </span>
  );
}