"use client";

import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  FileEdit,
  Layers,
} from "lucide-react";
import type { BranchReportStat } from "@/server/queries/reports";

export type BranchReportsChartProps = {
  data: {
    year: number;
    month: number;
    monthLabel: string;
    totalMonthReports: number;
    stats: BranchReportStat[];
  };
  locale: string;
};

export function BranchReportsChart({ data, locale }: BranchReportsChartProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [filterMode, setFilterMode] = useState<"top" | "all">("top");
  const [activeBar, setActiveBar] = useState<string | null>(null);

  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  // Ethiopian/Amharic month naming assistance or standard month localization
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

  // Aggregate stats summary
  const summary = useMemo(() => {
    let finalized = 0;
    let draft = 0;
    let voided = 0;
    for (const s of data.stats) {
      finalized += s.finalizedCount;
      draft += s.draftCount;
      voided += s.voidCount;
    }
    const activeBranches = data.stats.filter((s) => s.totalReports > 0).length;
    return { finalized, draft, voided, activeBranches };
  }, [data.stats]);

  // Formatted chart data
  const chartItems = useMemo(() => {
    const list = data.stats.map((s) => {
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
      // Show top 8 branches or branches with reports
      const withReports = list.filter((x) => x.total > 0);
      return withReports.length >= 4 ? withReports.slice(0, 10) : list.slice(0, 8);
    }
    return list;
  }, [data.stats, filterMode, locale]);

  const maxTotal = useMemo(() => {
    const m = Math.max(...chartItems.map((x) => x.total), 1);
    return Math.ceil(m * 1.15);
  }, [chartItems]);

  return (
    <section
      aria-labelledby="branch-reports-chart-heading"
      className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-xs)] transition-all"
    >
      {/* Header bar with contextual indicators and collapse toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--line)] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#bfdbfe] bg-[color:var(--acc-2)] text-[color:var(--acc)]">
            <BarChart3 className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="branch-reports-chart-heading"
                className="text-base font-semibold tracking-tight text-[color:var(--ink)]"
              >
                {tr("የቅርንጫፍ ሪፖርቶች ስታትስቲክስ", "Monthly Reports by Branch")}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[color:var(--line)] bg-[color:var(--surface-subtle)] px-2 py-0.5 text-xs font-medium text-[color:var(--ink-2)] tabular-nums">
                <Calendar className="h-3 w-3 text-[color:var(--mut)]" />
                <span>{localizedMonth}</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[color:var(--mut)]">
              {tr(
                "በአስተዳዳሪ እና ሱፐርቫይዘር ብቻ የሚታይ ወርሃዊ የሪፖርት ብዛት ምልከታ።",
                "Current month survey distribution across active branches (Admin & Supervisor).",
              )}
            </p>
          </div>
        </div>

        {/* Right side controls: view segmented filter and toggle collapse */}
        <div className="flex items-center gap-2">
          {isExpanded && (
            <div
              role="group"
              aria-label={tr("የእይታ ማጣሪያ", "Filter view")}
              className="inline-flex h-8 items-center rounded-md border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setFilterMode("top")}
                className={
                  "h-7 rounded-[5px] px-2.5 font-medium transition-colors " +
                  (filterMode === "top"
                    ? "bg-white text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                    : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                }
              >
                {tr("ዋና ዋናዎቹ", "Top Active")}
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={
                  "h-7 rounded-[5px] px-2.5 font-medium transition-colors " +
                  (filterMode === "all"
                    ? "bg-white text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                    : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                }
              >
                {tr("ሁሉም ቅርንጫፎች", "All Branches")}
              </button>
            </div>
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--line)] bg-white text-[color:var(--mut)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]"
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
        <div className="p-5 space-y-5">
          {/* Executive KPI overview chips */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--bg)] p-3">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--mut)]">
                <Layers className="h-3.5 w-3.5 text-[color:var(--acc)]" />
                <span>{tr("የወሩ ጠቅላላ ሪፖርቶች", "Total Month Reports")}</span>
              </span>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[color:var(--ink)]">
                {data.totalMonthReports.toLocaleString()}
              </div>
            </div>

            <div className="rounded-[var(--r)] border border-[#bbf7d0] bg-[color:var(--success-2)] p-3">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#15803d]">
                <FileCheck2 className="h-3.5 w-3.5" />
                <span>{tr("የተጠናቀቁ", "Finalized")}</span>
              </span>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#15803d]">
                {summary.finalized.toLocaleString()}
              </div>
            </div>

            <div className="rounded-[var(--r)] border border-[#fde68a] bg-[color:var(--warn-2)] p-3">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#b45309]">
                <FileEdit className="h-3.5 w-3.5" />
                <span>{tr("ረቂቅ / በመሰራት ላይ", "Drafts Pending")}</span>
              </span>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#b45309]">
                {summary.draft.toLocaleString()}
              </div>
            </div>

            <div className="rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--bg)] p-3">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--mut)]">
                <BarChart3 className="h-3.5 w-3.5 text-[color:var(--acc)]" />
                <span>{tr("ንቁ ቅርንጫፎች", "Reporting Branches")}</span>
              </span>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[color:var(--ink)]">
                {summary.activeBranches} / {data.stats.length}
              </div>
            </div>
          </div>

          {/* Chart viewport container */}
          <div className="rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)]/50 p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-[color:var(--mut)]">
              <span>{tr("የሪፖርት ብዛት በቅርንጫፍ", "Reports per branch")}</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-sm bg-[color:var(--acc)]"
                  />
                  <span className="font-medium text-[color:var(--ink-2)]">
                    {tr("የተመዘገቡ ሪፖርቶች", "Total Reports")}
                  </span>
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartItems}
                  margin={{ top: 12, right: 12, left: -16, bottom: 20 }}
                  onMouseMove={(state) => {
                    if (state && state.activeLabel) {
                      setActiveBar(String(state.activeLabel));
                    }
                  }}
                  onMouseLeave={() => setActiveBar(null)}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                  />
                  <XAxis
                    dataKey="displayName"
                    tick={{ fill: "#64748b", fontSize: 11, fontFamily: "var(--font-mono)" }}
                    tickLine={{ stroke: "#cbd5e1" }}
                    axisLine={{ stroke: "#cbd5e1" }}
                    interval={0}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, maxTotal]}
                    tick={{ fill: "#64748b", fontSize: 11, fontFamily: "var(--font-mono)" }}
                    tickLine={{ stroke: "#cbd5e1" }}
                    axisLine={{ stroke: "#cbd5e1" }}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(0, 91, 170, 0.05)" }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const item = payload[0].payload;
                      return (
                        <div className="rounded-lg border border-[color:var(--line)] bg-white p-3 shadow-[var(--shadow-md)]">
                          <div className="font-semibold text-[color:var(--ink)]">
                            {item.fullName}
                          </div>
                          <div className="font-mono text-xs text-[color:var(--mut)]">
                            Code: {item.code}
                          </div>
                          <div className="mt-2 space-y-1 border-t border-[color:var(--line)] pt-2 text-xs">
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[color:var(--mut)]">
                                {tr("ጠቅላላ ሪፖርት", "Total")}:
                              </span>
                              <span className="font-mono font-bold tabular-nums text-[color:var(--acc)]">
                                {item.total}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[color:var(--mut)]">
                                {tr("ተጠናቋል", "Finalized")}:
                              </span>
                              <span className="font-mono font-medium tabular-nums text-[#15803d]">
                                {item.finalized}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[color:var(--mut)]">
                                {tr("ረቂቅ", "Draft")}:
                              </span>
                              <span className="font-mono font-medium tabular-nums text-[#b45309]">
                                {item.draft}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="total"
                    name={tr("ሪፖርቶች", "Reports")}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  >
                    {chartItems.map((entry) => (
                      <Cell
                        key={`cell-${entry.id}`}
                        fill={
                          activeBar === entry.displayName
                            ? "#004687"
                            : entry.total > 0
                            ? "#005baa"
                            : "#cbd5e1"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
