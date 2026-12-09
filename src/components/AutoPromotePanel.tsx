"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, PauseCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusTag } from "@/components/ui/StatusTag";
import { toast } from "@/components/ui/Toast";
import { unwrap } from "@/lib/action-result";
import { updateAutoPromoteSettings } from "@/server/actions/parts";

export function AutoPromotePanel({
  initialEnabled,
  initialThreshold,
  qualifyingCount = 0,
  locale,
}: {
  initialEnabled: boolean;
  initialThreshold: number;
  qualifyingCount?: number;
  locale: string;
}) {
  const router = useRouter();
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const [enabled, setEnabled] = useState(initialEnabled);
  const [savedThreshold, setSavedThreshold] = useState(initialThreshold);
  const [thresholdInput, setThresholdInput] = useState(String(initialThreshold));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(initialEnabled);
    setSavedThreshold(initialThreshold);
    setThresholdInput(String(initialThreshold));
  }, [initialEnabled, initialThreshold]);

  const parsedThreshold = Number.parseInt(thresholdInput, 10);
  const validThreshold =
    Number.isFinite(parsedThreshold) && parsedThreshold >= 1 && parsedThreshold <= 100
      ? parsedThreshold
      : savedThreshold;
  const thresholdDirty = validThreshold !== savedThreshold || String(validThreshold) !== thresholdInput.trim();

  const applySettings = async (nextEnabled: boolean, nextThreshold: number, fromToggle: boolean) => {
    if (!Number.isInteger(nextThreshold) || nextThreshold < 1 || nextThreshold > 100) {
      toast.error(
        tr(
          "ገደቡ ከ1 እስከ 100 መካከል ያለ ሙሉ ቁጥር መሆን አለበት",
          "Minimum usage threshold must be a whole number between 1 and 100",
        ),
      );
      return;
    }

    setSaving(true);
    try {
      const res = unwrap(
        await updateAutoPromoteSettings({
          enabled: nextEnabled,
          threshold: nextThreshold,
        }),
      );
      setEnabled(res.settings.enabled);
      setSavedThreshold(res.settings.threshold);
      setThresholdInput(String(res.settings.threshold));

      if (res.autoPromotedCount > 0) {
        toast.success(
          tr(
            `${res.autoPromotedCount} ብቁ የሆኑ እቃዎች ወደ ዋናው ዝርዝር በራስ-ሰር ተጨምረዋል`,
            `${res.autoPromotedCount} qualifying custom part${res.autoPromotedCount === 1 ? "" : "s"} promoted to catalogue`,
          ),
        );
      } else if (fromToggle) {
        toast.success(
          res.settings.enabled
            ? tr("ራስ-ሰር ወደ ዝርዝር ማሳደግ ነቅቷል", "Auto-promote enabled")
            : tr("ራስ-ሰር ወደ ዝርዝር ማሳደግ ቆሟል", "Auto-promote disabled"),
        );
      } else {
        toast.success(
          tr("የራስ-ሰር ማሳደጊያ ገደብ ተቀምጧል", "Auto-promote threshold saved"),
        );
      }

      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tr("ቅንብሩን ማስቀመጥ አልተቻለም", "Could not update auto-promote settings"),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = () => {
    const raw = Number.parseInt(thresholdInput, 10);
    const nextThreshold =
      Number.isFinite(raw) && raw >= 1 && raw <= 100 ? raw : savedThreshold;
    void applySettings(!enabled, nextThreshold, true);
  };

  const handleSaveThreshold = () => {
    const raw = Number.parseInt(thresholdInput, 10);
    if (!Number.isFinite(raw) || raw < 1 || raw > 100) {
      toast.error(
        tr(
          "ገደቡ ከ1 እስከ 100 መካከል ያለ ሙሉ ቁጥር መሆን አለበት",
          "Minimum usage threshold must be a whole number between 1 and 100",
        ),
      );
      return;
    }
    void applySettings(enabled, raw, false);
  };

  return (
    <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r)] border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[color:var(--ink)]">
                {tr("በራስ-ሰር ወደ ዋናው ዝርዝር ማሳደግ", "Auto-promote custom parts")}
              </h2>
              {enabled ? (
                <StatusTag tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>
                  {tr("ነቅቷል", "Enabled")}
                </StatusTag>
              ) : (
                <StatusTag tone="neutral" icon={<PauseCircle className="h-3 w-3" />}>
                  {tr("ጠፍቷል", "Disabled")}
                </StatusTag>
              )}
              {!enabled && qualifyingCount > 0 && (
                <StatusTag tone="accent">
                  {tr(
                    `${qualifyingCount} ብቁ እቃ${qualifyingCount === 1 ? "" : "ዎች"} ዝግጁ`,
                    `${qualifyingCount} ready at ≥ ${savedThreshold}×`,
                  )}
                </StatusTag>
              )}
            </div>
            <p className="text-xs text-[color:var(--mut)]">
              {enabled
                ? tr(
                    `በእጅ የገባ እቃ ${savedThreshold} ጊዜ ወይም ከዚያ በላይ ጥቅም ላይ ሲውል ወደ ዋናው ዝርዝር በራስ-ሰር ይገባል።`,
                    `Manually added parts reaching ${savedThreshold} or more uses are automatically promoted to the master catalogue and linked across reports.`,
                  )
                : tr(
                    `ሲበራ ${savedThreshold}× ወይም ከዚያ በላይ የደረሱ እቃዎችን ወደ ዋናው ዝርዝር ያሳድጋል፤ ሲጠፋ ለግምገማ እዚህ ይቆያሉ።`,
                    `When enabled, custom parts reaching ${savedThreshold}+ uses auto-promote; while disabled, unmatched parts stay in the review queue for manual promotion.`,
                  )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2">
            <label
              htmlFor="auto-promote-threshold"
              className="text-xs font-medium text-[color:var(--ink-2)] whitespace-nowrap"
            >
              {tr("ዝቅተኛ አጠቃቀም", "Min. uses")}
            </label>
            <Input
              id="auto-promote-threshold"
              type="number"
              min={1}
              max={100}
              step={1}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSaveThreshold();
                }
              }}
              disabled={saving}
              className="!h-8 w-20 text-center font-mono text-xs tabular-nums"
              aria-label={tr("ዝቅተኛ የአጠቃቀም ገደብ", "Minimum usage threshold")}
            />
            <Button
              variant="secondary"
              size="xs"
              onClick={handleSaveThreshold}
              loading={saving}
              disabled={saving || !thresholdDirty}
              icon={<Check className="h-3 w-3" />}
            >
              {tr("አስቀምጥ", "Save")}
            </Button>
          </div>

          <div className="h-5 w-px bg-[color:var(--line)] hidden sm:block" aria-hidden="true" />

          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-[color:var(--ink)] whitespace-nowrap">
              {tr("ራስ-ሰር ማሳደግ", "Auto-promote")}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label={tr("ራስ-ሰር ወደ ዝርዝር ማሳደግ", "Toggle auto-promote")}
              disabled={saving}
              onClick={handleToggle}
              className={
                "relative inline-flex h-5 w-9 flex-none items-center rounded-full transition-colors disabled:opacity-50 " +
                (enabled ? "bg-[color:var(--acc)]" : "bg-[color:var(--line-2)]")
              }
            >
              <span
                className={
                  "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform " +
                  (enabled ? "translate-x-4" : "translate-x-0.5")
                }
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
