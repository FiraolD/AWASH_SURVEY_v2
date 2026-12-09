"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, GitMerge, PackagePlus, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { unwrap } from "@/lib/action-result";
import { mergeCustomPart, promoteCustomPart } from "@/server/actions/parts";

export type CustomPartRow = {
  en: string | null;
  am: string | null;
  timesUsed: number;
  dateAdded: string | null;
  lastUsed: string | null;
  surveyorName: string | null;
};

type CatalogHit = {
  id: string;
  names: Record<string, string>;
  usageCount: number;
};

export function CustomPartsTable({
  rows,
  locale,
  autoPromoteThreshold = 3,
}: {
  rows: CustomPartRow[];
  locale: string;
  autoPromoteThreshold?: number;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [promotedKeys, setPromotedKeys] = useState<Set<string>>(new Set());
  const [mergedKeys, setMergedKeys] = useState<Set<string>>(new Set());
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [mergeTarget, setMergeTarget] = useState<{ row: CustomPartRow; key: string } | null>(null);
  const [partQuery, setPartQuery] = useState("");
  const [partHits, setPartHits] = useState<CatalogHit[]>([]);
  const [searchingParts, setSearchingParts] = useState(false);
  const [selectedCatalogId, setSelectedCatalogId] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);

  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  useEffect(() => {
    if (!mergeTarget) return;
    const ctl = new AbortController();
    setSearchingParts(true);
    const term = partQuery.trim();
    const t = setTimeout(async () => {
      try {
        const url = term
          ? `/api/parts/search?q=${encodeURIComponent(term)}&limit=20`
          : `/api/parts/search?top=1&limit=15`;
        const res = await fetch(url, { signal: ctl.signal });
        if (!res.ok) return;
        const json = await res.json();
        setPartHits(json.items ?? []);
      } catch {
        // ignore abort/network
      } finally {
        if (!ctl.signal.aborted) setSearchingParts(false);
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [mergeTarget, partQuery]);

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

  const openMerge = (row: CustomPartRow, key: string) => {
    setMergeTarget({ row, key });
    setPartQuery(row.en?.trim() || row.am?.trim() || "");
    setSelectedCatalogId(null);
  };

  const confirmMerge = async () => {
    if (!mergeTarget || !selectedCatalogId) return;
    setMerging(true);
    try {
      const res = unwrap(
        await mergeCustomPart(
          mergeTarget.row.en ?? null,
          mergeTarget.row.am ?? null,
          selectedCatalogId,
        ),
      );
      setMergedKeys((prev) => new Set(prev).add(mergeTarget.key));
      toast.success(
        tr(
          `${res.linked} የሪፖርት እቃዎች ወደ መደበኛው ዝርዝር ተዋህደዋል`,
          `Merged ${res.linked} report item${res.linked === 1 ? "" : "s"} into catalog part`,
        ),
      );
      setMergeTarget(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Merge failed");
    } finally {
      setMerging(false);
    }
  };

  return (
    <>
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
                <th className="w-56 px-4 py-3 text-right whitespace-nowrap">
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
                const isMerged = mergedKeys.has(key);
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
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[color:var(--ink-2)] whitespace-nowrap">
                      <span>{r.timesUsed}</span>
                      {r.timesUsed >= autoPromoteThreshold && (
                        <span
                          className="ml-1.5 inline-block rounded border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--acc-ink)]"
                          title={tr("የገደቡ ብዛት ደርሷል", "Meets auto-promote threshold")}
                        >
                          ≥{autoPromoteThreshold}
                        </span>
                      )}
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
                      ) : isMerged ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--acc-ink)]">
                          <Check className="h-3.5 w-3.5" />
                          <span>{tr("ተዋህዷል", "Merged")}</span>
                        </span>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="xs"
                            icon={<GitMerge className="h-3 w-3" />}
                            onClick={() => openMerge(r, key)}
                          >
                            {tr("አዋህድ", "Merge")}
                          </Button>
                          <Button
                            variant="secondary"
                            size="xs"
                            loading={isBusy}
                            icon={<Plus className="h-3 w-3" />}
                            onClick={() => promote(r, key)}
                          >
                            {tr("ወደ ዝርዝር ጨምር", "Promote")}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={mergeTarget !== null}
        onClose={() => {
          if (!merging) setMergeTarget(null);
        }}
        title={tr("ወደ ነባር እቃ አዋህድ", "Merge into catalog part")}
        width="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setMergeTarget(null)}
              disabled={merging}
            >
              {tr("ተወው", "Cancel")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={confirmMerge}
              loading={merging}
              disabled={!selectedCatalogId}
            >
              {tr("አዋህድ", "Confirm merge")}
            </Button>
          </>
        }
      >
        {mergeTarget && (
          <div className="space-y-3 text-sm">
            <div className="rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-3 text-xs">
              <div className="font-medium text-[color:var(--mut)]">
                {tr("የሚዋሃድ ብጁ እቃ", "Custom part entry")}
              </div>
              <div className="mt-1 font-semibold text-[color:var(--ink)]">
                {mergeTarget.row.en || "—"} {mergeTarget.row.am ? `· ${mergeTarget.row.am}` : ""}
              </div>
              <div className="mt-0.5 text-[color:var(--mut)]">
                {tr("ጥቅም ላይ የዋለበት ብዛት", "Used")}: {mergeTarget.row.timesUsed}×
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[color:var(--mut)]" />
              <Input
                value={partQuery}
                onChange={(e) => setPartQuery(e.target.value)}
                placeholder={tr("የካታሎግ እቃ ይፈልጉ...", "Search existing catalog parts...")}
                className="pl-9"
              />
            </div>

            <div className="max-h-60 divide-y divide-[color:var(--line)] overflow-y-auto rounded-[var(--r)] border border-[color:var(--line)]">
              {searchingParts && partHits.length === 0 ? (
                <div className="p-4 text-center text-xs text-[color:var(--mut)]">
                  {tr("በመፈለግ ላይ...", "Searching catalog...")}
                </div>
              ) : partHits.length === 0 ? (
                <div className="p-4 text-center text-xs text-[color:var(--mut)]">
                  {tr("ምንም ተመሳሳይ እቃ አልተገኘም", "No matching catalog parts found")}
                </div>
              ) : (
                partHits.map((hit) => {
                  const selected = selectedCatalogId === hit.id;
                  return (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => setSelectedCatalogId(hit.id)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? "bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                          : "hover:bg-[color:var(--surface-subtle)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[color:var(--ink)]">
                          {hit.names.en || hit.names.am}
                        </div>
                        {hit.names.am && hit.names.en && (
                          <div className="truncate font-ethiopic text-[11px] text-[color:var(--mut)]">
                            {hit.names.am}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[color:var(--mut)]">
                        {hit.usageCount}×
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
