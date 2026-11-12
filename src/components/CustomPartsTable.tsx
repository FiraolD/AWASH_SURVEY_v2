"use client";

<<<<<<< HEAD
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toast";
import { unwrap } from "@/lib/action-result";
import { formatDate } from "@/lib/format";
import { promoteCustomPart } from "@/server/actions/parts";

type Row = { en: string; am: string; timesUsed: number; lastUsed: string | null };

export function CustomPartsTable({ rows, locale }: { rows: Row[]; locale: string }) {
  const tr = (am: string, en: string) => (locale === "am" ? am : en);
  if (rows.length === 0) {
    return (
      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white px-4 py-14 text-center text-[color:var(--mut)] shadow-[var(--shadow-sm)]">
        {tr("የሚጠብቅ በእጅ የተጻፈ እቃ የለም።", "Nothing waiting for review.")}
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-sm)]">
      {rows.map((r, i) => (
        <PromoteRow key={`${r.en}|${r.am}|${i}`} row={r} tr={tr} />
      ))}
    </div>
  );
}

function PromoteRow({ row, tr }: { row: Row; tr: (am: string, en: string) => string }) {
  const router = useRouter();
  const [en, setEn] = useState(row.en);
  const [am, setAm] = useState(row.am);
  const [busy, setBusy] = useState(false);
  const ready = en.trim() !== "" && am.trim() !== "";

  const add = async () => {
    setBusy(true);
    try {
      unwrap(await promoteCustomPart(en, am));
      toast.success(tr("ወደ ዝርዝሩ ተጨምሯል", "Added to the catalogue"));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add the part");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-[color:var(--line)] p-4 first:border-t-0">
      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-[color:var(--mut)]">{tr("የእንግሊዝኛ ስም", "English name")}</span>
          <Input value={en} onChange={(e) => setEn(e.target.value)} placeholder={tr("ያስፈልጋል", "required")} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-[color:var(--mut)]">{tr("የአማርኛ ስም", "Amharic name")}</span>
          <Input value={am} onChange={(e) => setAm(e.target.value)} placeholder={tr("ያስፈልጋል", "required")} className="font-ethiopic" />
        </label>
        <Button variant="primary" onClick={add} loading={busy} disabled={!ready}>
          + {tr("ወደ ዝርዝሩ ጨምር", "Add to catalogue")}
        </Button>
      </div>
      <p className="mt-2 text-xs text-[color:var(--mut)]">
        {tr(`${row.timesUsed} ጊዜ ጥቅም ላይ ውሏል`, `Used ${row.timesUsed} time${row.timesUsed === 1 ? "" : "s"}`)}
        {row.lastUsed ? ` · ${tr("መጨረሻ", "last")} ${formatDate(row.lastUsed)}` : ""}
      </p>
=======
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, PackagePlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { promoteCustomPart } from "@/server/actions/parts";

export type CustomPartRow = {
  en: string | null;
  am: string | null;
  timesUsed: number;
  lastUsed: string | null;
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
        await promoteCustomPart(en, am);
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
    <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-xs)]">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">English</th>
              <th className="px-4 py-3 whitespace-nowrap">አማርኛ</th>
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
                <td colSpan={5} className="px-4 py-14 text-center">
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
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
    </div>
  );
}
