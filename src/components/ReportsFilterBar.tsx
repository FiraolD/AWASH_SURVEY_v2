"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState } from "react";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import type { Messages } from "@/lib/i18n";

type FilterState = {
  plate: string;
  chassis: string;
  status: string;
  branch: string;
  from: string;
  to: string;
};

export function ReportsFilterBar({
  branches,
  messages,
  locale: localeProp,
}: {
  branches: { id: number; code: string; names: Record<string, string> }[];
  messages: Messages;
  locale?: string;
}) {
  const router = useRouter();
  const path = usePathname() ?? "";
  const sp = useSearchParams();

  const detectedLocale = localeProp ?? (path.split("/")[1] || "am");
  const isAm = detectedLocale === "am";
  const tr = (am: string, en: string) => (isAm ? am : en);

  const [v, setV] = useState<FilterState>({
    plate: sp?.get("plate") ?? "",
    chassis: sp?.get("chassis") ?? "",
    status: sp?.get("status") ?? "",
    branch: sp?.get("branch") ?? "",
    from: sp?.get("from") ?? "",
    to: sp?.get("to") ?? "",
  });

  const activeCount = Object.values(v).filter(Boolean).length;

  const pushFilters = (nextState: FilterState) => {
    const next = new URLSearchParams();
    for (const [k, val] of Object.entries(nextState)) {
      if (val) next.set(k, val);
    }
    next.set("page", "1");
    router.push(`${path}?${next.toString()}`);
  };

  const apply = () => pushFilters(v);

  const selectStatus = (status: string) => {
    const nextState = { ...v, status };
    setV(nextState);
    pushFilters(nextState);
  };

  const clear = () => {
    setV({ plate: "", chassis: "", status: "", branch: "", from: "", to: "" });
    router.push(path);
  };

  const statusTabs = [
    { value: "", label: tr("ሁሉም", "All") },
    { value: "finalized", label: tr("ተጠናቅቋል", "Finalized") },
    { value: "draft", label: tr("ረቂቅ", "Draft") },
    { value: "void", label: tr("ተሰርዟል", "Void") },
  ] as const;

  return (
    <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
      {/* Quick status switcher */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] pb-3.5">
        <div
          role="tablist"
          aria-label={messages.reports.status}
          className="inline-flex flex-wrap items-center gap-1 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-1"
        >
          {statusTabs.map((t) => {
            const active = v.status === t.value;
            return (
              <button
                key={t.value || "all"}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectStatus(t.value)}
                className={
                  "rounded-[var(--r-sm)] px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors " +
                  (active
                    ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                    : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                }
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <span className="text-xs text-[color:var(--mut)] tabular-nums">
          {activeCount > 0
            ? tr(
                `${activeCount} ማጣሪያ${activeCount === 1 ? "" : "ዎች"} ነቅተዋል`,
                `${activeCount} filter${activeCount === 1 ? "" : "s"} active`,
              )
            : tr(
                "በሰሌዳ፣ ሻሲ፣ ቅርንጫፍ ወይም ቀን ይፈልጉ",
                "Filter by plate, chassis, branch, or date",
              )}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {messages.reports.plate}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--mut)]" />
            <Input
              placeholder={tr("ለምሳሌ AA-2-B12345", "e.g. AA-2-B12345")}
              value={v.plate}
              onChange={(e) => setV({ ...v, plate: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && apply()}
              className="pl-8"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {messages.reports.chassis}
          </label>
          <Input
            placeholder={tr("የሻሲ ቁጥር", "Chassis no.")}
            value={v.chassis}
            onChange={(e) => setV({ ...v, chassis: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && apply()}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {messages.form.branch}
          </label>
          <Select
            value={v.branch}
            onChange={(e) => setV({ ...v, branch: e.target.value })}
          >
            <option value="">{tr("ሁሉም ቅርንጫፎች", "All branches")}</option>
            {branches?.map((b) => (
              <option key={b.id} value={b.id}>
                {(isAm ? b.names?.am || b.names?.en : b.names?.en || b.names?.am) ?? b.code}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {tr("ከቀን", "From date")}
          </label>
          <Input
            type="date"
            value={v.from}
            onChange={(e) => setV({ ...v, from: e.target.value })}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {tr("እስከ ቀን", "To date")}
          </label>
          <Input
            type="date"
            value={v.to}
            onChange={(e) => setV({ ...v, to: e.target.value })}
          />
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-end gap-2 border-t border-[color:var(--line)] pt-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={clear}
          disabled={activeCount === 0}
          icon={<RotateCcw className="h-3.5 w-3.5" />}
        >
          {tr("አጽዳ", "Clear")}
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={apply}
          icon={<Search className="h-3.5 w-3.5" />}
        >
          {tr("ፈልግ", "Search")}
        </Button>
      </div>
    </div>
  );
}