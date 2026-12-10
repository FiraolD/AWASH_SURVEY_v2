"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  FileEdit,
  Layers,
  RotateCcw,
  Wrench,
} from "lucide-react";
import type {
  DashboardBranchStatsData,
  PeriodBranchSummary,
  SurveySlaStats,
} from "@/server/queries/reports";

const BranchReportsBarCanvas = dynamic(
  () => import("./BranchReportsBarCanvas").then((m) => m.BranchReportsBarCanvas),
  {
    ssr: false,
    loading: () => <div className="skeleton h-full w-full rounded-[var(--r)]" />,
  },
);

export type BranchReportsChartProps = {
  data: DashboardBranchStatsData;
  slaStats?: SurveySlaStats | null;
  locale: string;
};

export function BranchReportsChart({
  data,
  slaStats,
  locale,
}: BranchReportsChartProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [periodScope, setPeriodScope] = useState<"month" | "all">("all");
  const [filterMode, setFilterMode] = useState<"top" | "all">("top");
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const activePeriod: PeriodBranchSummary =
    periodScope === "all" ? data.allTime : data.currentMonth;

  const localizedMonth = useMemo(() => {
    try {
      const d = new Date(data.year, data.month - 1, 1);
      return d.toLocaleString(locale === "am" ? "am-ET" : "en-US", {
        month: "long",
        year: "numeric",
      });
    } catch {
      return data.monthLabel;
    }
  }, [data.year, data.month, data.monthLabel, locale]);

  // Formatted chart data
  const chartItems = useMemo(() => {
    const list = activePeriod.stats.map((s) => {
      const name =
        locale === "am"
          ? s.branchNames.am || s.branchNames.en || s.branchCode
          : s.branchNames.en || s.branchCode;
      return {
        id: s.branchId,
        code: s.branchCode,
        fullName: name,
        displayName: s.branchCode,
        total: s.totalReports,
        finalized: s.finalizedCount,
        draft: s.draftCount,
        void: s.voidCount,
      };
    });

    if (filterMode === "top") {
      const withReports = list.filter((x) => x.total > 0);
      return withReports.length >= 4 ? withReports.slice(0, 10) : list.slice(0, 8);
    }
    return list;
  }, [activePeriod.stats, filterMode, locale]);

  const maxTotal = useMemo(() => {
    const m = Math.max(...chartItems.map((x) => x.total), 1);
    return Math.ceil(m * 1.15);
  }, [chartItems]);

  const scopeTitle =
    periodScope === "all"
      ? tr("የቅርንጫፍ ሪፖርቶች ስታትስቲክስ", "Reports by Branch")
      : tr("የወሩ የቅርንጫፍ ሪፖርቶች", "Monthly Reports by Branch");

  const scopeContextLabel =
    periodScope === "all"
      ? tr("ሁሉም ጊዜ", "All Time")
      : localizedMonth;

  const hasHistoricalBeyondMonth =
    data.allTime.totalReports !== data.currentMonth.totalReports;

  return (
    <section
      aria-labelledby="branch-reports-chart-heading"
      className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)] transition-all"
    >
      {/* Header bar with unboxed scope metadata, period/branch switches, and collapse toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--line)] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r)] border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="branch-reports-chart-heading"
                className="text-base font-semibold tracking-tight text-[color:var(--ink)]"
              >
                {scopeTitle}
              </h2>
              <span aria-hidden="true" className="text-[color:var(--line-2)]">·</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--mut)] tabular-nums">
                <Calendar className="h-3.5 w-3.5" />
                <span>{scopeContextLabel}</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[color:var(--mut)] tabular-nums">
              {periodScope === "all"
                ? tr(
                    `በሲስተሙ ውስጥ ያሉ ${data.allTime.totalReports.toLocaleString()} ሪፖርቶች በ${activePeriod.totalBranches} ቅርንጫፎች ስርጭት (በዚህ ወር፡ ${data.currentMonth.totalReports.toLocaleString()})።`,
                    `All-time system totals across ${activePeriod.totalBranches} branches: ${data.allTime.totalReports.toLocaleString()} reports (${data.currentMonth.totalReports.toLocaleString()} in ${localizedMonth}).`,
                  )
                : hasHistoricalBeyondMonth
                  ? tr(
                      `የዚህ ወር ሪፖርቶች (${data.fromDate} – ${data.toDate}) · ጠቅላላ የሲስተም ሪፖርቶች፡ ${data.allTime.totalReports.toLocaleString()}`,
                      `Current month (${data.fromDate} – ${data.toDate}) · All-time system total: ${data.allTime.totalReports.toLocaleString()} reports.`,
                    )
                  : tr(
                      `የዚህ ወር ሪፖርቶች ስርጭት በ${activePeriod.totalBranches} ንቁ ቅርንጫፎች።`,
                      `Current month survey distribution across ${activePeriod.totalBranches} branches.`,
                    )}
            </p>
          </div>
        </div>

        {/* Right side controls: period switcher, branch view filter, and collapse toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {isExpanded && (
            <>
              <div
                role="group"
                aria-label={tr("የጊዜ ክልል", "Time scope")}
                className="inline-flex h-8 items-center rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setPeriodScope("all")}
                  className={
                    "h-7 rounded-[6px] px-2.5 font-medium whitespace-nowrap transition-colors " +
                    (periodScope === "all"
                      ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                      : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                  }
                >
                  {tr("ሁሉም ጊዜ", "All Time")}
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodScope("month")}
                  className={
                    "h-7 rounded-[6px] px-2.5 font-medium whitespace-nowrap transition-colors " +
                    (periodScope === "month"
                      ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                      : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                  }
                >
                  {tr("የዚህ ወር", "This Month")}
                </button>
              </div>

              <div
                role="group"
                aria-label={tr("የእይታ ማጣሪያ", "Filter view")}
                className="inline-flex h-8 items-center rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setFilterMode("top")}
                  className={
                    "h-7 rounded-[6px] px-2.5 font-medium whitespace-nowrap transition-colors " +
                    (filterMode === "top"
                      ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                      : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                  }
                >
                  {tr("ዋና ዋናዎቹ", "Top Active")}
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("all")}
                  className={
                    "h-7 rounded-[6px] px-2.5 font-medium whitespace-nowrap transition-colors " +
                    (filterMode === "all"
                      ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                      : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                  }
                >
                  {tr("ሁሉም ቅርንጫፎች", "All Branches")}
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-label={
              isExpanded
                ? tr("ስታትስቲክስ ሰብስብ", "Collapse chart")
                : tr("ስታትስቲክስ ዘርጋ", "Expand chart")
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] text-[color:var(--mut)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]"
          >
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div>
          {/* Unified hairline-divided KPI strip (single surface, zero nested card boxes) */}
          <div className="grid grid-cols-2 border-b border-[color:var(--line)] bg-[color:var(--bg)]/45 sm:grid-cols-4 sm:divide-x sm:divide-[color:var(--line)]">
            <div className="px-5 py-3.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--mut)]">
                <Layers className="h-3.5 w-3.5 text-[color:var(--acc-ink)]" />
                <span>
                  {periodScope === "all"
                    ? tr("ጠቅላላ ሪፖርቶች", "Total Reports")
                    : tr("የወሩ ጠቅላላ ሪፖርቶች", "Total Month Reports")}
                </span>
              </span>
              <div className="mt-1 flex items-baseline gap-2 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
                <span>{activePeriod.totalReports.toLocaleString()}</span>
                {activePeriod.voidCount > 0 && (
                  <span className="text-xs font-medium text-[color:var(--mut)]">
                    ({tr("የተሰረዙ", "Void")}: {activePeriod.voidCount.toLocaleString()})
                  </span>
                )}
              </div>
            </div>

            <div className="border-l border-[color:var(--line)] px-5 py-3.5 sm:border-l-0">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--success)]">
                <FileCheck2 className="h-3.5 w-3.5" />
                <span>{tr("የተጠናቀቁ", "Finalized")}</span>
              </span>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--success)]">
                {activePeriod.finalizedCount.toLocaleString()}
              </div>
            </div>

            <div className="border-t border-[color:var(--line)] px-5 py-3.5 sm:border-t-0">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--warn)]">
                <FileEdit className="h-3.5 w-3.5" />
                <span>{tr("ረቂቅ / በመሰራት ላይ", "Drafts Pending")}</span>
              </span>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--warn)]">
                {activePeriod.draftCount.toLocaleString()}
              </div>
            </div>

            <div className="border-l border-t border-[color:var(--line)] px-5 py-3.5 sm:border-l-0 sm:border-t-0">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--mut)]">
                <BarChart3 className="h-3.5 w-3.5 text-[color:var(--acc-ink)]" />
                <span>{tr("ንቁ ቅርንጫፎች", "Reporting Branches")}</span>
              </span>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
                {activePeriod.reportingBranches}
                <span className="text-sm font-normal text-[color:var(--mut)]">
                  {" "}
                  / {activePeriod.totalBranches}
                </span>
              </div>
            </div>
          </div>

          {slaStats && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--line)] bg-[color:var(--card)] px-5 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-[color:var(--acc-ink)]" />
                  <span className="text-[color:var(--mut)]">
                    {tr("አማካይ የማጠናቀቂያ ጊዜ", "Avg turnaround")}:
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[color:var(--ink)]">
                    {slaStats.avgTurnaroundHours}h
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <RotateCcw className="h-3.5 w-3.5 text-[color:var(--warn)]" />
                  <span className="text-[color:var(--mut)]">
                    {tr("እንደገና የመከፈት መጠን", "Reopen rate")}:
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[color:var(--ink)]">
                    {slaStats.reopenRatePct}%
                  </span>
                  {slaStats.reopenedCount > 0 && (
                    <span className="font-mono text-[11px] text-[color:var(--mut)]">
                      ({slaStats.reopenedCount})
                    </span>
                  )}
                </div>
              </div>

              {slaStats.topParts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[color:var(--mut)]">
                    <Wrench className="h-3 w-3" />
                    <span>{tr("ብዙ የተለወጡ እቃዎች", "Top replaced")}:</span>
                  </span>
                  {slaStats.topParts.slice(0, 4).map((p, idx) => (
                    <span
                      key={`${p.nameEn}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-[var(--r-sm)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[color:var(--ink-2)]"
                    >
                      <span className="max-w-[140px] truncate font-medium">
                        {locale === "am" ? p.nameAm || p.nameEn : p.nameEn || p.nameAm}
                      </span>
                      <span className="font-mono font-semibold text-[color:var(--acc-ink)]">
                        {p.count}×
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Open chart viewport */}
          <div className="p-5">
            <div className="mb-3 flex items-center justify-between text-xs text-[color:var(--mut)]">
              <span>{tr("የሪፖርት ብዛት በቅርንጫፍ", "Reports per branch")}</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[color:var(--ink-2)]">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-sm bg-[color:var(--acc-ink)]"
                />
                <span>{tr("የተመዘገቡ ሪፖርቶች", "Total Reports")}</span>
              </span>
            </div>

            <div className="h-64 w-full">
              <BranchReportsBarCanvas
                chartItems={chartItems}
                maxTotal={maxTotal}
                isDark={isDark}
                locale={locale}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
