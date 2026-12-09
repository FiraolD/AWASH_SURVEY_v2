import Link from "next/link";
import { ShieldCheck, ShieldAlert, Search, Ban } from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { getReport } from "@/server/queries/reports";
import { verifyReportSignature } from "@/lib/security/reportVerification";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

export default async function PublicVerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ id?: string; sig?: string }>;
}) {
  const { locale } = await params;
  const currentLocale: Locale = isLocale(locale) ? locale : "en";
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);
  const sp = await searchParams;
  const reportId = (sp.id ?? "").trim();
  const sig = (sp.sig ?? "").trim();

  let status: "idle" | "authentic" | "voided" | "invalid" = "idle";
  let reportData: Awaited<ReturnType<typeof getReport>> = null;

  if (reportId || sig) {
    if (!UUID_RE.test(reportId)) {
      status = "invalid";
    } else {
      reportData = await getReport(reportId);
      if (!reportData) {
        status = "invalid";
      } else if (reportData.report.status === "void") {
        status = "voided";
      } else if (reportData.report.status !== "finalized") {
        status = "invalid";
      } else {
        const valid = verifyReportSignature(
          {
            id: reportData.report.id,
            reportNo: reportData.report.reportNo,
            revisionNo: reportData.report.revisionNo,
            finalizedAt: reportData.report.finalizedAt,
          },
          sig,
        );
        status = valid ? "authentic" : "invalid";
      }
    }
  }

  return (
    <div className="min-h-screen bg-[color:var(--bg)] px-4 py-8 text-[color:var(--ink)] sm:py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] px-5 py-4 shadow-[var(--shadow-xs)]">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Awash Insurance S.C."
              className="h-10 w-auto rounded-[var(--r-sm)] object-contain"
            />
            <div>
              <h1 className="text-sm font-bold text-[color:var(--acc-strong)] sm:text-base">
                {tr(
                  "አዋሽ ኢንሹራንስ አ.ማ. — የሰነድ ትክክለኛነት ማረጋገጫ",
                  "Awash Insurance S.C. — Survey Verification",
                )}
              </h1>
              <p className="text-xs text-[color:var(--mut)]">
                {tr(
                  "የተሽከርካሪ የዳሰሳ ጥናት ሪፖርት ዲጂታል ማረጋገጫ",
                  "Digital authenticity check for finalized motor survey reports",
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Link
              href={`/en/verify${reportId ? `?id=${encodeURIComponent(reportId)}&sig=${encodeURIComponent(sig)}` : ""}`}
              className={`rounded-[var(--r-sm)] px-2 py-1 font-medium ${
                currentLocale === "en"
                  ? "bg-[color:var(--acc)] text-white"
                  : "border border-[color:var(--line)] text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)]"
              }`}
            >
              EN
            </Link>
            <Link
              href={`/am/verify${reportId ? `?id=${encodeURIComponent(reportId)}&sig=${encodeURIComponent(sig)}` : ""}`}
              className={`rounded-[var(--r-sm)] px-2 py-1 font-medium ${
                currentLocale === "am"
                  ? "bg-[color:var(--acc)] text-white"
                  : "border border-[color:var(--line)] text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)]"
              }`}
            >
              አማ
            </Link>
          </div>
        </div>

        {status === "authentic" && reportData && (
          <div className="rounded-[var(--r-lg)] border border-[color:var(--ok-border)] bg-[color:var(--card)] p-6 shadow-[var(--shadow-sm)]">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--ok-soft)] text-[color:var(--ok)]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[color:var(--ok)]">
                  {tr(
                    "ትክክለኛ እና የተረጋገጠ ሪፖርት",
                    "Authentic & Verified Survey Report",
                  )}
                </h2>
                <p className="mt-1 text-xs text-[color:var(--mut)]">
                  {tr(
                    "ይህ ሰነድ ከአዋሽ ኢንሹራንስ ዋና መዝገብ ጋር ተመሳሳይ እና ያልተቀየረ መሆኑ ተረጋግጧል።",
                    "The digital signature matches Awash Insurance's official record for this finalized survey.",
                  )}
                </p>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-[color:var(--line)] pt-4 text-xs sm:grid-cols-2">
              <VerifyField
                label={tr("የሪፖርት ቁጥር", "Report number")}
                value={reportData.report.reportNo ?? "—"}
                mono
              />
              <VerifyField
                label={tr("ክለሳ", "Revision")}
                value={`#${Number(reportData.report.revisionNo ?? 0)}`}
                mono
              />
              <VerifyField
                label={tr("ቅርንጫፍ", "Branch")}
                value={reportData.branchName ?? "—"}
              />
              <VerifyField
                label={tr("የተጠናቀቀበት ቀን", "Finalized date")}
                value={
                  reportData.report.finalizedAt
                    ? formatDate(reportData.report.finalizedAt)
                    : "—"
                }
              />
              <VerifyField
                label={tr("የሰሌዳ ቁጥር", "Plate no.")}
                value={reportData.report.plateNo ?? "—"}
                mono
              />
              <VerifyField
                label={tr("የሻንሲ ቁጥር", "Chassis no.")}
                value={reportData.report.chassisNo ?? "—"}
                mono
              />
              <VerifyField
                label={tr("ሞዴል", "Model")}
                value={reportData.report.model ?? "—"}
              />
              <VerifyField
                label={tr("የተመረተበት ዓመት", "Manufacture year")}
                value={
                  reportData.report.manufactureYear
                    ? String(reportData.report.manufactureYear)
                    : "—"
                }
                mono
              />
              <VerifyField
                label={tr("የሽፋን ዓይነት", "Coverage")}
                value={
                  reportData.report.coverage === "comprehensive"
                    ? tr("ሙሉ ሽፋን", "Comprehensive")
                    : reportData.report.coverage === "third_party"
                      ? tr("ሶስተኛ ወገን", "Third Party")
                      : "—"
                }
              />
              <VerifyField
                label={tr("የይገባኛል ጥያቄ መለያ", "Claim ref.")}
                value={reportData.report.claimRef ?? "—"}
                mono
              />
            </dl>
          </div>
        )}

        {status === "voided" && reportData && (
          <div className="rounded-[var(--r-lg)] border border-[color:var(--danger-border)] bg-[color:var(--danger-soft)] p-6">
            <div className="flex items-start gap-3">
              <Ban className="mt-0.5 h-6 w-6 shrink-0 text-[color:var(--danger)]" />
              <div>
                <h2 className="text-base font-bold text-[color:var(--danger)]">
                  {tr("ይህ ሪፖርት ተሰርዟል (VOID)", "This Report Has Been Voided")}
                </h2>
                <p className="mt-1 text-xs text-[color:var(--ink-2)]">
                  {tr(
                    `ሪፖርት ቁጥር ${reportData.report.reportNo ?? "—"} በአዋሽ ኢንሹራንስ ተሰርዟል እና ለክፍያ ወይም ለጥገና ተቀባይነት የለውም።`,
                    `Report ${reportData.report.reportNo ?? "—"} was voided and is no longer valid.`,
                  )}
                </p>
              </div>
            </div>
          </div>
        )}

        {status === "invalid" && (
          <div className="rounded-[var(--r-lg)] border border-[color:var(--danger-border)] bg-[color:var(--danger-soft)] p-6">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-[color:var(--danger)]" />
              <div>
                <h2 className="text-base font-bold text-[color:var(--danger)]">
                  {tr(
                    "የማረጋገጫ ፊርማው ትክክል አይደለም",
                    "Verification Failed or Invalid Signature",
                  )}
                </h2>
                <p className="mt-1 text-xs text-[color:var(--ink-2)]">
                  {tr(
                    "ይህ ሪፖርት አልተገኘም፣ ገና አልተጠናቀቀም፣ ወይም QR/ፊርማው ተቀይሯል።",
                    "No finalized survey report matched this ID and cryptographic signature.",
                  )}
                </p>
              </div>
            </div>
          </div>
        )}

        <form
          method="GET"
          action={`/${currentLocale}/verify`}
          className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--mut)]">
            {tr("በእጅ ማረጋገጫ", "Manual Signature Check")}
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[color:var(--ink-2)]">
                {tr("የሪፖርት ID (UUID)", "Report ID (UUID)")}
              </label>
              <input
                name="id"
                defaultValue={reportId}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="h-9 w-full rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface)] px-3 font-mono text-xs text-[color:var(--ink)] outline-none focus:border-[color:var(--acc)]"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[color:var(--ink-2)]">
                {tr("ፊርማ (Signature)", "Signature")}
              </label>
              <input
                name="sig"
                defaultValue={sig}
                placeholder="24-char signature"
                className="h-9 w-full rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface)] px-3 font-mono text-xs text-[color:var(--ink)] outline-none focus:border-[color:var(--acc)]"
                required
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] bg-[color:var(--acc)] px-4 text-xs font-semibold text-white hover:bg-[color:var(--acc-h)]"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{tr("አረጋግጥ", "Verify report")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function VerifyField({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] px-3 py-2">
      <dt className="text-[11px] font-medium text-[color:var(--mut)]">{label}</dt>
      <dd
        className={`mt-0.5 text-xs font-semibold text-[color:var(--ink)] ${
          mono ? "font-mono tabular-nums" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
