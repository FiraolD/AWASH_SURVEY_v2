import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { getReport } from "@/server/queries/reports";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { PrintSheet } from "@/components/PrintSheet";
import {
  getActiveSession,
  getSupervisorBranchRestriction,
} from "@/server/permissions";

export default async function PreviewPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const user = await getActiveSession();
  if (!user) notFound();

  const data = await getReport(id);
  if (!data) notFound();

  const restrictedBranchId = getSupervisorBranchRestriction(user);
  if (
    (user.role === "surveyor" && data.report.surveyorId !== user.id) ||
    (restrictedBranchId != null && data.report.branchId !== restrictedBranchId)
  ) {
    notFound();
  }

  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const messages = getMessages(currentLocale);
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] px-4 py-3 shadow-[var(--shadow-xs)]">
        <div className="flex items-center gap-3">
          <Link
            href={`/${currentLocale}/reports/${id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-3 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {data.report.status === "finalized"
                ? tr("ሪፖርቱን ይመልከቱ", "View report")
                : messages.app.back}
            </span>
          </Link>
          <span className="hidden font-mono text-xs text-[color:var(--mut)] sm:inline">
            {data.report.reportNo ?? tr("ረቂቅ ሪፖርት", "Draft Report")} · A4 (210 × 296 mm)
          </span>
        </div>

        <a
          href={`/api/reports/${id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] bg-[color:var(--acc)] px-4 text-xs font-semibold text-white shadow-[var(--shadow-xs)] hover:bg-[color:var(--acc-h)] whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{messages.app.print}</span>
        </a>
      </div>

      <div className="overflow-x-auto rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-4 sm:p-8 print:overflow-visible print:border-0 print:bg-white print:p-0">
        <PrintSheet
          locale={currentLocale}
          messages={messages}
          report={data.report}
          branchName={data.branchName}
          items={data.items}
        />
      </div>
    </div>
  );
}