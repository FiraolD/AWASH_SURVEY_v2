"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import type { Messages } from "@/lib/i18n";

const EMPTY = { plate: "", chassis: "", status: "", branch: "", from: "", to: "" };

export function ReportsFilterBar({
  branches,
  messages,
  locale,
}: {
  branches: { id: number; code: string; names: Record<string, string> }[];
  messages: Messages;
  locale?: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const lang = locale ?? path.split("/")[1] ?? "en";
  const tr = (am: string, en: string) => (lang === "am" ? am : en);

  const [v, setV] = useState({
    plate: sp?.get("plate") ?? "",
    chassis: sp?.get("chassis") ?? "",
    status: sp?.get("status") ?? "",
    branch: sp?.get("branch") ?? "",
    from: sp?.get("from") ?? "",
    to: sp?.get("to") ?? "",
  });
  const [open, setOpen] = useState(false); // phones: collapsed by default
  const [pending, start] = useTransition();
  const activeCount = Object.values(v).filter(Boolean).length;

  const push = (next: typeof v) => {
    const q = new URLSearchParams();
    for (const [k, val] of Object.entries(next)) if (val) q.set(k, String(val));
    const size = sp?.get("size");
    if (size) q.set("size", size);
    const qs = q.toString();
    start(() => router.replace(qs ? `${path}?${qs}` : path)); // replace: filtering shouldn't fill the back-button history
  };

  // Filters apply by themselves ~0.4 s after the last change (Enter applies immediately)
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => push(v), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  const apply = () => push(v);
  const clear = () => setV(EMPTY);

  return (
    <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-3 shadow-[var(--shadow-sm)]">
      <div className="flex items-center justify-between gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex items-center gap-2 rounded-[var(--r)] px-1 py-1 text-sm font-medium"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 5h18l-7 8v6l-4-2v-4z" />
          </svg>
          {tr("አጣራ", "Filters")}
          {activeCount > 0 && (
            <span className="rounded-full bg-[color:var(--acc)] px-1.5 text-[11px] font-bold text-white">{activeCount}</span>
          )}
          <span className="text-[color:var(--mut)]">{open ? "▲" : "▼"}</span>
        </button>
        {pending && <span className="text-xs text-[color:var(--mut)]">{tr("በመፈለግ ላይ…", "Searching…")}</span>}
      </div>

      <div className={(open ? "mt-3 block" : "hidden") + " md:mt-0 md:block"}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <Input
            placeholder={messages.reports.plate}
            value={v.plate}
            onChange={(e) => setV({ ...v, plate: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && apply()}
          />
          <Input
            placeholder={messages.reports.chassis}
            value={v.chassis}
            onChange={(e) => setV({ ...v, chassis: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && apply()}
          />
          <Select
            value={v.status}
            onChange={(e) => setV({ ...v, status: e.target.value })}
            className="font-medium"
            aria-label={messages.reports.status}
          >
            <option value="">{tr("ሁሉም ሁኔታዎች", "All statuses")}</option>
            <option value="finalized">{tr("የተጠናቀቀ", "Finalized")}</option>
            <option value="draft">{tr("ረቂቅ", "Draft")}</option>
            <option value="void">{tr("የተሰረዘ", "Void")}</option>
          </Select>
          <Select
            value={v.branch}
            onChange={(e) => setV({ ...v, branch: e.target.value })}
            aria-label={tr("ቅርንጫፍ", "Branch")}
          >
            <option value="">{tr("ሁሉም ቅርንጫፎች", "All branches")}</option>
            {branches?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.names?.[lang] ?? b.names?.en ?? b.code}
              </option>
            ))}
          </Select>
          <Input
            type="date"
            value={v.from}
            onChange={(e) => setV({ ...v, from: e.target.value })}
            title={tr("ከቀን", "From date")}
            aria-label={tr("ከቀን", "From date")}
          />
          <Input
            type="date"
            value={v.to}
            onChange={(e) => setV({ ...v, to: e.target.value })}
            title={tr("እስከ ቀን", "To date")}
            aria-label={tr("እስከ ቀን", "To date")}
          />
        </div>
        <div className="mt-3 flex items-center justify-end gap-3">
          {pending && <span className="hidden text-xs text-[color:var(--mut)] md:inline">{tr("በመፈለግ ላይ…", "Searching…")}</span>}
          {activeCount > 0 && (
            <Button variant="ghost" size="sm" onClick={clear}>
              {tr("አጽዳ", "Clear filters")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
