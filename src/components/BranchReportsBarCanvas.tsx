"use client";

import { useState } from "react";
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

export type BranchChartDatum = {
  id: number;
  code: string;
  fullName: string;
  displayName: string;
  total: number;
  finalized: number;
  draft: number;
  void: number;
};

type BranchReportsBarCanvasProps = {
  chartItems: BranchChartDatum[];
  maxTotal: number;
  isDark: boolean;
  locale: string;
};

export function BranchReportsBarCanvas({
  chartItems,
  maxTotal,
  isDark,
  locale,
}: BranchReportsBarCanvasProps) {
  const [activeBar, setActiveBar] = useState<string | null>(null);
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  return (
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
          stroke={isDark ? "#1e293b" : "#e2e8f0"}
        />
        <XAxis
          dataKey="displayName"
          tick={{
            fill: isDark ? "#94a3b8" : "#64748b",
            fontSize: 11,
            fontFamily: "var(--font-mono)",
          }}
          tickLine={{ stroke: isDark ? "#334155" : "#cbd5e1" }}
          axisLine={{ stroke: isDark ? "#334155" : "#cbd5e1" }}
          interval={0}
        />
        <YAxis
          allowDecimals={false}
          domain={[0, maxTotal]}
          tick={{
            fill: isDark ? "#94a3b8" : "#64748b",
            fontSize: 11,
            fontFamily: "var(--font-mono)",
          }}
          tickLine={{ stroke: isDark ? "#334155" : "#cbd5e1" }}
          axisLine={{ stroke: isDark ? "#334155" : "#cbd5e1" }}
        />
        <Tooltip
          cursor={{
            fill: isDark
              ? "rgba(0, 181, 226, 0.10)"
              : "rgba(35, 62, 144, 0.06)",
          }}
          content={({ active, payload }) => {
            if (!active || !payload || !payload.length) return null;
            const item = payload[0].payload as BranchChartDatum;
            return (
              <div className="rounded-lg border border-[color:var(--line)] bg-[color:var(--card)] p-3 shadow-[var(--shadow)]">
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
                    <span className="font-mono font-bold tabular-nums text-[color:var(--acc-ink)]">
                      {item.total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[color:var(--mut)]">
                      {tr("ተጠናቋል", "Finalized")}:
                    </span>
                    <span className="font-mono font-medium tabular-nums text-[color:var(--success)]">
                      {item.finalized}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[color:var(--mut)]">
                      {tr("ረቂቅ", "Draft")}:
                    </span>
                    <span className="font-mono font-medium tabular-nums text-[color:var(--warn)]">
                      {item.draft}
                    </span>
                  </div>
                  {item.void > 0 && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[color:var(--mut)]">
                        {tr("ተሰርዟል", "Void")}:
                      </span>
                      <span className="font-mono font-medium tabular-nums text-[color:var(--rep)]">
                        {item.void}
                      </span>
                    </div>
                  )}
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
                  ? isDark
                    ? "#03b5e1"
                    : "#05379a"
                  : entry.total > 0
                    ? isDark
                      ? "#00b5e2"
                      : "#233e90"
                    : isDark
                      ? "#334155"
                      : "#cbd5e1"
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
