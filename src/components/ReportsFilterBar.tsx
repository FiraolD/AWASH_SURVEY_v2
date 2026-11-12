"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState } from "react";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import type { Messages } from "@/lib/i18n";

export function ReportsFilterBar({
  branches,
  messages,
}: {
  branches: { id: number; code: string; names: Record<string, string> }[];
  messages: Messages;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();

  const [v, setV] = useState({
    plate: sp?.get("plate") ?? "",
    chassis: sp?.get("chassis") ?? "",
    status: sp?.get("status") ?? "",
    branch: sp?.get("branch") ?? "",
    from: sp?.get("from") ?? "",
    to: sp?.get("to") ?? "",
  });

  const activeCount = Object.values(v).filter(Boolean).length;

  const apply = () => {
    const next = new URLSearchParams();
    for (const [k, val] of Object.entries(v || {})) {
      if (val) next.set(k, val);
    }
    next.set("page", "1");
    router.push(`${path}?${next.toString()}`);
  };

  const clear = () => {
    setV({ plate: "", chassis: "", status: "", branch: "", from: "", to: "" });
    router.push(path);
  };

  return (
    <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-4 shadow-[var(--shadow-xs)]">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {messages.reports.plate}
          </label>
          <Input
            placeholder="e.g. AA-2-B12345"
            value={v.plate}
            onChange={(e) => setV({ ...v, plate: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && apply()}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {messages.reports.chassis}
          </label>
          <Input
            placeholder="Chassis no."
            value={v.chassis}
            onChange={(e) => setV({ ...v, chassis: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && apply()}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {messages.reports.status}
          </label>
          <Select
            value={v.status}
            onChange={(e) => setV({ ...v, status: e.target.value })}
          >
            <option value="">All statuses</option>
            <option value="finalized">Finalized</option>
            <option value="draft">Draft</option>
            <option value="void">Void</option>
          </Select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            {messages.form.branch}
          </label>
          <Select
            value={v.branch}
            onChange={(e) => setV({ ...v, branch: e.target.value })}
          >
            <option value="">All branches</option>
            {branches?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.names?.en ?? b.code}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            From date
          </label>
          <Input
            type="date"
            value={v.from}
            onChange={(e) => setV({ ...v, from: e.target.value })}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
            To date
          </label>
          <Input
            type="date"
            value={v.to}
            onChange={(e) => setV({ ...v, to: e.target.value })}
          />
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line)] pt-3">
        <span className="text-xs text-[color:var(--mut)] tabular-nums">
          {activeCount > 0
            ? `${activeCount} filter${activeCount === 1 ? "" : "s"} active`
            : "Filter by vehicle, status, branch, or date"}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={clear}
            disabled={activeCount === 0}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Clear
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={apply}
            icon={<Search className="h-3.5 w-3.5" />}
          >
            Search
          </Button>
        </div>
      </div>
    </div>
  );
}