import Link from "next/link";
import {
  ArrowUpRight,
  Ban,
  CheckCircle2,
  FileEdit,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
} from "lucide-react";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";
import {
  listReportsPaged,
  getMonthlyBranchReportStats,
  getSurveySlaStats,
} from "@/server/queries/reports";
import { listBranches } from "@/server/queries/branches";
import {
  getActiveSession,
  getSupervisorBranchRestriction,
} from "@/server/permissions";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { StatusTag, type StatusTone } from "@/components/ui/StatusTag";
import { ReportsFilterBar } from "@/components/ReportsFilterBar";
import { BranchReportsChart } from "@/components/BranchReportsChart";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ locale }, sp, user, branches] = await Promise.all([
    params,
    searchParams,
    getActiveSession(),
    listBranches(),
  ]);
  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const messages = getMessages(currentLocale);

  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  const role = user?.role;
  const restrictedBranchId = user ? getSupervisorBranchRestriction(user) : undefined;
  const visibleBranches =
    restrictedBranchId != null
      ? branches.filter((b) => b.id === restrictedBranchId)
      : branches;
  const showSurveyor = role === "admin" || role === "supervisor";
  const canSeeStats = role === "admin" || role === "supervisor";
  const pageSize = sp.size ? Number(sp.size) : 10;

  const [monthlyStats, slaStats, pagedReports] = await Promise.all([
    canSeeStats ? getMonthlyBranchReportStats() : Promise.resolve(null),
    canSeeStats ? getSurveySlaStats(restrictedBranchId) : Promise.resolve(null),
    listReportsPaged({
      plate: sp.plate,
      chassis: sp.chassis,
      status: (sp.status as "draft" | "finalized" | "void" | undefined) || undefined,
      branchId:
        restrictedBranchId ?? (sp.branch ? Number(sp.branch) : undefined),
      dateFrom: sp.from,
      dateTo: sp.to,
      surveyorId: role === "surveyor" ? user?.id : undefined,
      page: sp.page ? Number(sp.page) : 1,
      pageSize,
    }),
  ]);
  const { rows, total, page } = pagedReports;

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

  const coverageLabel: Record<string, string> = {
    comprehensive: currentLocale === "am" ? "ሙሉ · Full" : "Comprehensive",
    third_party: currentLocale === "am" ? "ሦስተኛ · 3rd" : "Third party",
  };

  const isSearching = !!(
    sp.plate ||
    sp.chassis ||
    sp.status ||
    sp.branch ||
    sp.from ||
    sp.to
  );

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {isSearching
              ? tr("የፍለጋ ውጤቶች", "Search Results")
              : tr("የዳሰሳ ሪፖርቶች", "Survey Reports")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              `ከ ${total.toLocaleString()} ሪፖርቶች ${rows.length} በማሳየት ላይ`,
              `Showing ${rows.length} of ${total.toLocaleString()} total reports`,
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href={`/${currentLocale}/reports/export`}>
            <Button variant="secondary" icon={<FileSpreadsheet className="h-4 w-4" />}>
              {tr("ሪፖርት ላክ", "Export reports")}
            </Button>
          </Link>
          <Link href={`/${currentLocale}/reports/new`}>
            <Button variant="primary" icon={<Plus className="h-4 w-4" />}>
              {messages.reports.new}
            </Button>
          </Link>
        </div>
      </header>

      {canSeeStats && monthlyStats && (
        <BranchReportsChart
          data={monthlyStats}
          slaStats={slaStats}
          locale={currentLocale}
        />
      )}

      <ReportsFilterBar branches={visibleBranches} messages={messages} />

      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">
                  {tr("መለያ ቁጥር", "Report no.")}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {messages.form.reportDate}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">
                  {messages.reports.plate}
                </th>
                <th className="hidden px-4 py-3 whitespace-nowrap md:table-cell">
                  {messages.reports.chassis}
                </th>
                <th className="hidden px-4 py-3 whitespace-nowrap md:table-cell">
                  {messages.form.coverage}
                </th>
                <th className="hidden px-4 py-3 whitespace-nowrap lg:table-cell">
                  {messages.form.branch}
                </th>
                {showSurveyor && (
                  <th className="hidden px-4 py-3 whitespace-nowrap xl:table-cell">
                    {tr("ሰርቬየር", "Surveyor")}
                  </th>
                )}
                <th className="px-4 py-3 whitespace-nowrap">
                  {messages.reports.status}
                </th>
                <th className="w-28 px-4 py-3 text-right whitespace-nowrap">
                  {tr("እርምጃ", "Actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--line)]">
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={showSurveyor ? 9 : 8}
                    className="px-4 py-16 text-center"
                  >
                    <div className="mx-auto flex max-w-sm flex-col items-center space-y-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
                        <FileText className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-medium text-[color:var(--ink)]">
                        {messages.reports.empty}
                      </p>
                      <p className="text-xs text-[color:var(--mut)]">
                        {isSearching
                          ? tr(
                              "ማጣሪያዎቹን በማስተካከል እንደገና ይሞክሩ።",
                              "Try adjusting or clearing your search filters.",
                            )
                          : tr(
                              "የመጀመሪያውን የዳሰሳ ሪፖርት በመፍጠር ይጀምሩ።",
                              "Start a motor damage assessment report to log parts and print forms.",
                            )}
                      </p>
                      {!isSearching && (
                        <Link
                          href={`/${currentLocale}/reports/new`}
                          className="pt-1"
                        >
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<Plus className="h-3.5 w-3.5" />}
                          >
                            {messages.reports.new}
                          </Button>
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              )}

              {rows.map((r) => {
                const sm = statusMeta[r.status] ?? {
                  label: r.status,
                  tone: "neutral" as StatusTone,
                  icon: null,
                };
                return (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-[color:var(--bg)]/60"
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link
                        href={`/${currentLocale}/reports/${r.id}`}
                        className="font-mono text-xs font-semibold text-[color:var(--acc-ink)] hover:underline"
                      >
                        {r.report_no ?? tr("ረቂቅ", "Draft")}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[color:var(--ink-2)] whitespace-nowrap">
                      {r.report_date}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[color:var(--ink)] whitespace-nowrap">
                      {r.plate_no ?? "—"}
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-xs text-[color:var(--mut)] whitespace-nowrap md:table-cell">
                      {r.chassis_no ?? "—"}
                    </td>
                    <td className="hidden px-4 py-3 text-xs font-medium whitespace-nowrap md:table-cell">
                      {r.coverage ? (
                        <span
                          className={
                            r.coverage === "comprehensive"
                              ? "text-[color:var(--acc-ink)]"
                              : "text-[color:var(--ink-2)]"
                          }
                        >
                          {coverageLabel[r.coverage] ?? r.coverage}
                        </span>
                      ) : (
                        <span className="text-[color:var(--mut)]">—</span>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-xs text-[color:var(--mut)] whitespace-nowrap lg:table-cell">
                      {r.branch_code}
                    </td>
                    {showSurveyor && (
                      <td className="hidden px-4 py-3 text-xs text-[color:var(--ink-2)] whitespace-nowrap xl:table-cell">
                        {r.surveyor_name ?? "—"}
                      </td>
                    )}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusTag tone={sm.tone} icon={sm.icon}>
                        {sm.label}
                      </StatusTag>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          href={`/${currentLocale}/reports/${r.id}/preview`}
                          title={messages.app.print}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[color:var(--line)] bg-[color:var(--card)] px-2 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]"
                        >
                          <Printer className="h-3 w-3" />
                          <span className="hidden sm:inline">
                            {tr("እይታ", "Preview")}
                          </span>
                        </Link>
                        <Link
                          href={`/${currentLocale}/reports/${r.id}`}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] px-2 text-xs font-medium text-[color:var(--acc-ink)] hover:opacity-90"
                        >
                          <span>{tr("ክፈት", "Open")}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[color:var(--line)]">
          <Pagination page={page} pageSize={pageSize} total={total} />
        </div>
      </div>
    </section>
  );
}