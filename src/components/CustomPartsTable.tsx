"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, PackagePlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { unwrap } from "@/lib/action-result";
import { promoteCustomPart } from "@/server/actions/parts";

export type CustomPartRow = {
  en: string | null;
  am: string | null;
  timesUsed: number;
  dateAdded: string | null;
  lastUsed: string | null;
  surveyorName: string | null;
};

export function CustomPartsTable({
  rows,
  locale,
}: {
  rows: CustomPartRow[];
  locale: string;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [promotedKeys, setPromotedKeys] = useState<Set<string>>(new Set());
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const promote = (r: CustomPartRow, key: string) => {
    const en = r.en?.trim() || "";
    const am = r.am?.trim() || "";
    if (!en && !am) return;
    setBusyKey(key);
    start(async () => {
      try {
        unwrap(await promoteCustomPart(en, am));
        setPromotedKeys((prev) => new Set(prev).add(key));
        toast.success(
          tr("ወደ ዋናው የእቃ ዝርዝር ተጨምሯል", "Promoted to parts catalog"),
        );
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Promotion failed");
      } finally {
        setBusyKey(null);
      }
    });
  };

  return (
    <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">English</th>
              <th className="px-4 py-3 whitespace-nowrap">አማርኛ</th>
              <th className="px-4 py-3 whitespace-nowrap">
                {tr("ሰርቬየር", "Surveyor")}
              </th>
              <th className="px-4 py-3 whitespace-nowrap">
                {tr("የተጨመረበት ቀን", "Date added")}
              </th>
              <th className="px-4 py-3 text-right whitespace-nowrap">
                {tr("ብዛት", "Times used")}
              </th>
              <th className="px-4 py-3 whitespace-nowrap">
                {tr("የመጨረሻ ጊዜ", "Last used")}
              </th>
              <th className="w-40 px-4 py-3 text-right whitespace-nowrap">
                {tr("እርምጃ", "Action")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--line)]">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-14 text-center">
                  <div className="mx-auto flex max-w-sm flex-col items-center space-y-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
                      <PackagePlus className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-medium text-[color:var(--ink)]">
                      {tr("ምንም በእጅ የተጨመረ እቃ የለም", "No unmatched custom parts")}
                    </p>
                    <p className="text-xs text-[color:var(--mut)]">
                      {tr(
                        "ሰርቬየሮች ከዝርዝሩ ውጪ እቃ ሲያስገቡ እዚህ ይታያል።",
                        "Manually typed parts that are not in the catalog yet will appear here for review.",
                      )}
                    </p>
                  </div>
                </td>
              </tr>
            )}

            {rows.map((r, i) => {
              const key = `${r.en ?? ""}::${r.am ?? ""}::${i}`;
              const isPromoted = promotedKeys.has(key);
              const isBusy = busyKey === key;

              return (
                <tr
                  key={key}
                  className="transition-colors hover:bg-[color:var(--bg)]/60"
                >
                  <td className="px-4 py-3 font-medium text-[color:var(--ink)]">
                    {r.en || "—"}
                  </td>
                  <td className="px-4 py-3 font-ethiopic text-[color:var(--ink-2)]">
                    {r.am || "—"}
                  </td>
                  <td className="px-4 py-3 text-[color:var(--ink-2)] whitespace-nowrap">
                    {r.surveyorName || "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-[color:var(--mut)] whitespace-nowrap">
                    {r.dateAdded
                      ? new Date(r.dateAdded).toLocaleDateString(
                          locale === "am" ? "am-ET" : "en-GB",
                        )
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[color:var(--ink-2)]">
                    {r.timesUsed}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-[color:var(--mut)] whitespace-nowrap">
                    {r.lastUsed
                      ? new Date(r.lastUsed).toLocaleDateString(
                          locale === "am" ? "am-ET" : "en-GB",
                        )
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {isPromoted ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--success)]">
                        <Check className="h-3.5 w-3.5" />
                        <span>{tr("ተጨምሯል", "Promoted")}</span>
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        size="xs"
                        loading={isBusy}
                        icon={<Plus className="h-3 w-3" />}
                        onClick={() => promote(r, key)}
                      >
                        {tr("ወደ ዝርዝር ጨምር", "Promote")}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
