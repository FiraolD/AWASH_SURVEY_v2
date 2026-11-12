"use client";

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
    </div>
  );
}
