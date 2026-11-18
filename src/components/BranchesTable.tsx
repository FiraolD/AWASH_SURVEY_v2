"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { unwrap } from "@/lib/action-result";
import { createBranch, setBranchActive, updateBranch } from "@/server/actions/branches";

type Row = {
  id: number;
  code: string;
  names: Record<string, string>;
  isActive: boolean;
  userCount: number;
  reportCount: number;
};

export function BranchesTable({ rows, locale }: { rows: Row[]; locale: string }) {
  const router = useRouter();
  const tr = (am: string, en: string) => (locale === "am" ? am : en);
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const toggle = async (r: Row) => {
    setBusyId(r.id);
    try {
      unwrap(await setBranchActive(r.id, !r.isActive));
      toast.success(r.isActive ? tr("ቅርንጫፉ ቆሟል", "Branch deactivated") : tr("ቅርንጫፉ ነቅቷል", "Branch activated"));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the branch");
    } finally {
      setBusyId(null);
    }
  };

  const name = (r: Row) => (locale === "am" ? r.names.am || r.names.en : r.names.en || r.names.am) ?? r.code;
  const other = (r: Row) => (locale === "am" ? r.names.en : r.names.am);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm tabular-nums text-[color:var(--mut)]">
          {tr(`${rows.length} ቅርንጫፎች`, `${rows.length} branches`)}
          {" · "}
          {tr(`${rows.filter((r) => r.isActive).length} ንቁ`, `${rows.filter((r) => r.isActive).length} active`)}
        </p>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setCreating(true)}
        >
          {tr("ቅርንጫፍ ጨምር", "Add branch")}
        </Button>
      </div>

      {/* phones */}
      <div className="space-y-3 md:hidden">
        {rows.map((r) => (
          <div
            key={r.id}
            className={"rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)] " + (r.isActive ? "" : "opacity-60")}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium text-[color:var(--ink)]">{name(r)}</div>
                <div className="text-xs text-[color:var(--mut)]">{other(r)}</div>
              </div>
              <span className="rounded-md border border-[color:var(--line)] bg-[color:var(--surface-subtle)] px-2 py-0.5 font-mono text-xs font-semibold text-[color:var(--ink)]">
                {r.code}
              </span>
            </div>
            <div className="mt-1.5 text-xs tabular-nums text-[color:var(--mut)]">
              {tr(`${r.userCount} ተጠቃሚዎች`, `${r.userCount} users`)} · {tr(`${r.reportCount} ሪፖርቶች`, `${r.reportCount} reports`)}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[color:var(--line)] pt-3">
              <div className="flex items-center gap-2">
                <Switch on={r.isActive} busy={busyId === r.id} onChange={() => toggle(r)} label={r.isActive ? tr("አቁም", "Deactivate") : tr("አንቃ", "Activate")} />
                <span className="text-xs text-[color:var(--mut)]">{r.isActive ? tr("ንቁ", "Active") : tr("ንቁ አይደለም", "Inactive")}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setEditing(r)}>
                {tr("አርትዕ", "Edit")}
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* tablets and desktops */}
      <div className="hidden overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)] md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">{tr("ኮድ", "Code")}</th>
                <th className="px-4 py-3 whitespace-nowrap">{tr("እንግሊዝኛ", "English")}</th>
                <th className="px-4 py-3 whitespace-nowrap">አማርኛ</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">{tr("ተጠቃሚዎች", "Users")}</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">{tr("ሪፖርቶች", "Reports")}</th>
                <th className="px-4 py-3 whitespace-nowrap">{tr("ሁኔታ", "Status")}</th>
                <th className="w-24 px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--line)]">
              {rows.map((r) => (
                <tr key={r.id} className={"transition-colors hover:bg-[color:var(--bg)]/60 " + (r.isActive ? "" : "opacity-60")}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[color:var(--ink)] whitespace-nowrap">{r.code}</td>
                  <td className="px-4 py-3 text-[color:var(--ink)]">{r.names.en ?? "—"}</td>
                  <td className="px-4 py-3 font-ethiopic text-[color:var(--ink-2)]">{r.names.am ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[color:var(--ink-2)]">{r.userCount}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[color:var(--ink-2)]">{r.reportCount}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Switch on={r.isActive} busy={busyId === r.id} onChange={() => toggle(r)} label={r.isActive ? tr("አቁም", "Deactivate") : tr("አንቃ", "Activate")} />
                      <span className="text-xs text-[color:var(--mut)]">{r.isActive ? tr("ንቁ", "Active") : tr("ንቁ አይደለም", "Inactive")}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button variant="secondary" size="xs" onClick={() => setEditing(r)}>
                      {tr("አርትዕ", "Edit")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <BranchModal
        key={editing ? `e${editing.id}` : creating ? "new" : "closed"}
        open={creating || editing !== null}
        initial={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        tr={tr}
        onSaved={() => {
          setCreating(false);
          setEditing(null);
          router.refresh();
        }}
      />
    </>
  );
}

function BranchModal({
  open,
  initial,
  onClose,
  onSaved,
  tr,
}: {
  open: boolean;
  initial: Row | null;
  onClose: () => void;
  onSaved: () => void;
  tr: (am: string, en: string) => string;
}) {
  const [code, setCode] = useState(initial?.code ?? "");
  const [en, setEn] = useState(initial?.names.en ?? "");
  const [am, setAm] = useState(initial?.names.am ?? "");
  const [saving, setSaving] = useState(false);
  const locked = !!initial && initial.reportCount > 0;

  const save = async () => {
    setSaving(true);
    try {
      const data = { code, en, am };
      unwrap(initial ? await updateBranch(initial.id, data) : await createBranch(data));
      toast.success(initial ? tr("ቅርንጫፉ ተዘምኗል", "Branch updated") : tr("ቅርንጫፉ ተፈጥሯል", "Branch created"));
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the branch");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? tr("ቅርንጫፍ አርትዕ", "Edit branch") : tr("አዲስ ቅርንጫፍ", "New branch")}
      width="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {tr("ሰርዝ", "Cancel")}
          </Button>
          <Button variant="primary" onClick={save} loading={saving} disabled={!code.trim() || !en.trim() || !am.trim()}>
            {tr("አስቀምጥ", "Save")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field
          label={tr("ኮድ", "Code")}
          required
          hint={
            locked
              ? tr("በሪፖርቶች ውስጥ ስለሚገኝ ኮዱ ሊቀየር አይችልም", "Locked: reports already use this code")
              : tr("2–8 ፊደላት ወይም አሃዞች (ለምሳሌ ADD)", "2–8 letters or digits, e.g. ADD — appears in report numbers")
          }
        >
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} disabled={locked} className="font-mono uppercase" autoFocus={!initial} />
        </Field>
        <Field label={tr("የእንግሊዝኛ ስም", "English name")} required>
          <Input value={en} onChange={(e) => setEn(e.target.value)} />
        </Field>
        <Field label={tr("የአማርኛ ስም", "Amharic name")} required>
          <Input value={am} onChange={(e) => setAm(e.target.value)} className="font-ethiopic" />
        </Field>
      </div>
    </Modal>
  );
}

function Switch({ on, onChange, label, busy }: { on: boolean; onChange: () => void; label: string; busy?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={onChange}
      className={
        "relative inline-flex h-5 w-9 flex-none items-center rounded-full transition-colors disabled:opacity-50 " +
        (on ? "bg-[color:var(--success)]" : "bg-[color:var(--line-2)]")
      }
    >
      <span
        className={"inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform " + (on ? "translate-x-4" : "translate-x-0.5")}
      />
    </button>
  );
}
