import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  FileEdit,
  Printer,
} from "lucide-react";
import { getReport } from "@/server/queries/reports";
import { auth } from "@/server/auth";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import { ReportForm } from "@/components/ReportForm";
import { listBranches } from "@/server/queries/branches";
import { StatusTag, type StatusTone } from "@/components/ui/StatusTag";

export default async function ReportPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;

  const session = await auth();
  if (!session?.user) return notFound();

  const [data, branches] = await Promise.all([
    getReport(id),
    listBranches(),
  ]);

  if (!data) return notFound();

  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const messages = getMessages(currentLocale);
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);
  const readonly = data.report.status !== "draft";

  const statusMeta: Record<
    string,
    { label: string; tone: StatusTone; icon: React.ReactNode }
  > = {
    draft: {
      label: tr("ረቂቅ", "Draft"),
      tone: "warn",
      icon: <FileEdit className="h-3 w-3" />,
    },
    finalized: {
      label: tr("ተጠናቅቋል", "Finalized"),
      tone: "success",
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    void: {
      label: tr("ተሰርዟል", "Void"),
      tone: "neutral",
      icon: <Ban className="h-3 w-3" />,
    },
  };

  const sm = statusMeta[data.report.status] ?? {
    label: data.report.status,
    tone: "neutral" as StatusTone,
    icon: null,
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-balance font-mono text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
              {data.report.reportNo ?? tr("ረቂቅ ሪፖርት", "Draft Report")}
            </h1>
            <StatusTag tone={sm.tone} icon={sm.icon}>
              {sm.label}
            </StatusTag>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--mut)]">
            <span>{data.branchName || "Awash Insurance"}</span>
            {data.report.plateNo && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[color:var(--ink-2)]">
                  {data.report.plateNo}
                </span>
              </>
            )}
            {data.report.reportDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {data.report.reportDate}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/${currentLocale}/reports`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-white px-3 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{tr("ሁሉም ሪፖርቶች", "All reports")}</span>
          </Link>
          <Link
            href={`/${currentLocale}/reports/${id}/preview`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-white px-3 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{tr("የሕትመት እይታ", "Print preview")}</span>
          </Link>
        </div>
      </header>

      <ReportForm
        locale={currentLocale}
        messages={messages}
        report={data.report}
        items={data.items}
        branches={branches}
        readonly={readonly}
      />
    </div>
  );
}