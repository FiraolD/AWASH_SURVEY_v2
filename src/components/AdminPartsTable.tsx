"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { StatusTag } from "@/components/ui/StatusTag";
import { toast } from "@/components/ui/Toast";
import { deletePart, setPartActive, upsertPart } from "@/server/actions/parts";
import { unwrap } from "@/lib/action-result";

function useTr() {
  const am = usePathname()?.split("/")[1] === "am";
  return (a: string, e: string) => (am ? a : e);
}

type Row = {
  id: string;
  code: string | null;
  en: string;
  am: string;
  isActive: boolean;
  usageCount: number;
  source: string;
};

export function AdminPartsTable({
  rows,
  total,
  page,
  pageSize,
}: {
  rows: Row[];
  total: number;
  page: number;
  pageSize: number;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
<<<<<<< HEAD
  const [pending, start] = useTransition();
  const tr = useTr();
=======
  const [, start] = useTransition();
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2

  const [q, setQ] = useState(sp?.get("q") ?? "");
  const [active, setActive] = useState(sp?.get("active") ?? "all");

  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Row | null>(null);

  const hasFilters = Boolean(q.trim() || (active && active !== "all"));

  const submitFilters = () => {
    const next = new URLSearchParams(sp?.toString() || "");
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    if (active && active !== "all") next.set("active", active);
    else next.delete("active");
    next.set("page", "1");
    router.push(`${path}?${next.toString()}`);
  };

  const clearFilters = () => {
    setQ("");
    setActive("all");
    router.push(path);
  };

  const toggleActive = (row: Row) => {
    start(async () => {
      try {
        unwrap(await setPartActive(row.id, !row.isActive));
        toast.success(row.isActive ? tr("እቃው ቆሟል", "Part deactivated") : tr("እቃው ነቅቷል", "Part activated"));
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update the part");
      }
    });
  };

  const doDelete = (row: Row) => {
    start(async () => {
      try {
        unwrap(await deletePart(row.id));
        toast.success(tr("እቃው ቆሟል", "Part deactivated"));
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update the part");
      }
    });
  };

  return (
    <>
<<<<<<< HEAD
      {/* Filter bar */}
      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-3 shadow-[var(--shadow-sm)]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_auto_auto]">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitFilters()}
            placeholder={tr("በእንግሊዝኛ ወይም በአማርኛ ፈልግ…", "Search English or Amharic…")}
          />
=======
      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-4 shadow-[var(--shadow-xs)]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_auto_auto_auto]">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--mut)]"
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitFilters()}
              placeholder="Search English or Amharic…"
              className="pl-9"
            />
          </div>
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
          <Select value={active} onChange={(e) => setActive(e.target.value)}>
            <option value="all">{tr("ሁሉም ሁኔታዎች", "All statuses")}</option>
            <option value="active">{tr("ንቁ ብቻ", "Active only")}</option>
            <option value="inactive">{tr("ንቁ ያልሆኑ ብቻ", "Inactive only")}</option>
          </Select>
<<<<<<< HEAD
          <Button variant="secondary" onClick={submitFilters}>{tr("አጣራ", "Apply filters")}</Button>
=======
          {hasFilters && (
            <Button
              variant="ghost"
              onClick={clearFilters}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              Clear
            </Button>
          )}
          <Button variant="secondary" onClick={submitFilters}>
            Apply filters
          </Button>
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
          <Button
            variant="primary"
            onClick={() => setCreating(true)}
            icon={<Plus className="h-4 w-4" />}
          >
            {tr("እቃ ጨምር", "Add part")}
          </Button>
        </div>
      </div>

<<<<<<< HEAD
      {/* Phones: cards */}
      <div className="space-y-3 md:hidden">
        {rows.length === 0 && (
          <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white px-4 py-10 text-center text-[color:var(--mut)]">
            {tr("ከማጣሪያው ጋር የሚመሳሰል እቃ የለም።", "No parts match these filters.")}
          </div>
        )}
        {rows.map((r) => (
          <div
            key={r.id}
            className={"rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-4 shadow-[var(--shadow-sm)] " + (r.isActive ? "" : "opacity-60")}
          >
            <div className="font-medium">{r.en || "—"}</div>
            <div className="font-ethiopic text-sm text-[color:var(--ink-2)]">{r.am || "—"}</div>
            <div className="mt-1 text-xs text-[color:var(--mut)]">
              {r.code ? <span className="mr-2 font-mono">{r.code}</span> : null}
              {tr("ጥቅም", "Uses")}: {r.usageCount}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusSwitch on={r.isActive} onChange={() => toggleActive(r)} label={r.isActive ? tr("አቁም", "Deactivate") : tr("አንቃ", "Activate")} />
                <span className="text-xs text-[color:var(--mut)]">{r.isActive ? tr("ንቁ", "Active") : tr("ንቁ አይደለም", "Inactive")}</span>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="secondary" size="sm" onClick={() => setEditing(r)}>{tr("አርትዕ", "Edit")}</Button>
                <Button variant="outline-danger" size="sm" onClick={() => setConfirmDelete(r)}>{tr("አቁም", "Deactivate")}</Button>
              </div>
            </div>
          </div>
        ))}
        <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white">
          <Pagination page={page} pageSize={pageSize} total={total} />
        </div>
      </div>

      {/* Tablets and desktops: table */}
      <div className="hidden overflow-x-auto md:block rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-sm)]">
        <table className="w-full text-sm">
          <thead className="bg-[color:var(--bg)] text-left text-xs uppercase tracking-wide text-[color:var(--mut)]">
            <tr>
              <th className="px-4 py-3">{tr("እንግሊዝኛ", "English")}</th>
              <th className="px-4 py-3">አማርኛ</th>
              <th className="hidden px-4 py-3 md:table-cell">{tr("ኮድ", "Code")}</th>
              <th className="px-4 py-3 text-right">{tr("ጥቅም", "Uses")}</th>
              <th className="px-4 py-3">{tr("ሁኔታ", "Status")}</th>
              <th className="w-24 px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-[color:var(--mut)]">
                  {tr("ከማጣሪያው ጋር የሚመሳሰል እቃ የለም።", "No parts match these filters.")}
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr
                key={r.id}
                className="border-t border-[color:var(--line)] hover:bg-[color:var(--bg)]/50"
              >
                <td className="px-4 py-3 font-medium">{r.en || "—"}</td>
                <td className="px-4 py-3">{r.am || "—"}</td>
                <td className="hidden px-4 py-3 font-mono text-xs text-[color:var(--mut)] md:table-cell">
                  {r.code || "—"}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{r.usageCount}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <StatusSwitch
                      on={r.isActive}
                      onChange={() => toggleActive(r)}
                      label={r.isActive ? tr("አቁም", "Deactivate") : tr("አንቃ", "Activate")}
                    />
                    <span className="text-xs text-[color:var(--mut)]">{r.isActive ? tr("ንቁ", "Active") : tr("ንቁ አይደለም", "Inactive")}</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <Button variant="icon" size="xs" onClick={() => setEditing(r)} title={tr("አርትዕ", "Edit")}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                      </svg>
                    </Button>
                    <Button
                      variant="icon"
                      size="xs"
                      onClick={() => setConfirmDelete(r)}
                      title={tr("አቁም", "Deactivate")}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 6h18M8 6v14a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V6M10 11v6M14 11v6" />
                      </svg>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
=======
      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-xs)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">English</th>
                <th className="px-4 py-3 whitespace-nowrap">አማርኛ</th>
                <th className="hidden px-4 py-3 whitespace-nowrap md:table-cell">Code</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Uses</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="w-28 px-4 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--line)]">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
                        <Wrench className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-medium text-[color:var(--ink)]">
                        No parts match these filters
                      </p>
                      <p className="text-xs text-[color:var(--mut)]">
                        Try clearing your search query or adding a new part.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className="transition-colors hover:bg-[color:var(--bg)]/60"
                >
                  <td className="px-4 py-3 font-medium text-[color:var(--ink)]">
                    {r.en || "—"}
                  </td>
                  <td className="px-4 py-3 font-ethiopic text-[color:var(--ink-2)]">
                    {r.am || "—"}
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-xs text-[color:var(--mut)] md:table-cell">
                    {r.code || "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[color:var(--ink-2)]">
                    {r.usageCount}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {r.isActive ? (
                      <StatusTag
                        tone="success"
                        icon={<CheckCircle2 className="h-3 w-3" />}
                      >
                        Active
                      </StatusTag>
                    ) : (
                      <StatusTag tone="neutral" icon={<Ban className="h-3 w-3" />}>
                        Inactive
                      </StatusTag>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        variant="icon"
                        size="xs"
                        onClick={() => setEditing(r)}
                        title="Edit part"
                        aria-label="Edit part"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="icon"
                        size="xs"
                        onClick={() => toggleActive(r)}
                        title={r.isActive ? "Deactivate" : "Activate"}
                        aria-label={r.isActive ? "Deactivate part" : "Activate part"}
                      >
                        {r.isActive ? (
                          <Power className="h-3.5 w-3.5" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        variant="icon"
                        size="xs"
                        onClick={() => setConfirmDelete(r)}
                        title="Deactivate permanently"
                        aria-label="Deactivate permanently"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
        <div className="border-t border-[color:var(--line)]">
          <Pagination page={page} pageSize={pageSize} total={total} />
        </div>
      </div>

      <PartFormModal
        open={creating || editing !== null}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        initial={editing}
        onSaved={() => {
          setCreating(false);
          setEditing(null);
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && doDelete(confirmDelete)}
        title={tr("ይህን እቃ ማቆም?", "Deactivate this part?")}
        message={
          confirmDelete
            ? `"${confirmDelete.en}" will be hidden from surveyor search but stays attached to existing reports. You can reactivate it any time.`
            : ""
        }
        confirmLabel={tr("አቁም", "Deactivate")}
        danger
      />
    </>
  );
}

function PartFormModal({
  open,
  onClose,
  initial,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial: Row | null;
  onSaved: () => void;
}) {
  const [en, setEn] = useState(initial?.en ?? "");
  const [am, setAm] = useState(initial?.am ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const tr = useTr();

  useEffect(() => {
    if (open) {
      setEn(initial?.en ?? "");
      setAm(initial?.am ?? "");
      setCode(initial?.code ?? "");
      setIsActive(initial?.isActive ?? true);
    }
  }, [initial, open]);

  const submit = async () => {
    if (!en.trim() || !am.trim()) {
      toast.error(tr("የእንግሊዝኛና የአማርኛ ስሞች ያስፈልጋሉ", "Both English and Amharic names are required"));
      return;
    }
    setSaving(true);
    try {
      unwrap(await upsertPart({
        id: initial?.id,
        en: en.trim(),
        am: am.trim(),
        code: code.trim(),
        isActive,
      }));
      toast.success(initial ? tr("እቃው ተዘምኗል", "Part updated") : tr("እቃው ተፈጥሯል", "Part created"));
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? tr("እቃ አርትዕ", "Edit part") : tr("አዲስ እቃ ጨምር", "Add a new part")}
      footer={
        <>
<<<<<<< HEAD
          <Button variant="secondary" onClick={onClose}>{tr("ሰርዝ", "Cancel")}</Button>
          <Button variant="primary" onClick={submit} loading={saving}>
            {initial ? tr("ለውጦችን አስቀምጥ", "Save changes") : tr("እቃ ፍጠር", "Create part")}
=======
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={submit} loading={saving}>
            {initial ? "Save changes" : "Create part"}
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
          </Button>
        </>
      }
    >
      <div className="space-y-4">
<<<<<<< HEAD
        <Field label={tr("የእንግሊዝኛ ስም", "English name")} hint={tr("በእንግሊዝኛ ሲፈለግ ለሰርቬየሮች ይታያል", "Shown to surveyors when searching in English")}>
          <Input value={en} onChange={(e) => setEn(e.target.value)} placeholder="e.g. Front bumper" autoFocus />
        </Field>
        <Field label={tr("የአማርኛ ስም", "Amharic name")} hint={tr("በታተመው ሪፖርት ላይ ይታያል", "Shown on the printed report")}>
          <Input value={am} onChange={(e) => setAm(e.target.value)} placeholder="e.g. የፊት ፓራውልት" />
        </Field>
        <Field label={tr("የውስጥ ኮድ (አማራጭ)", "Internal code (optional)")}>
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. TOY-52119-0K010" />
=======
        <Field
          label="English name"
          hint="Shown to surveyors when searching in English"
          required
        >
          <Input
            value={en}
            onChange={(e) => setEn(e.target.value)}
            placeholder="e.g. Front bumper"
            autoFocus
          />
        </Field>
        <Field label="Amharic name" hint="Shown on the printed report" required>
          <Input
            value={am}
            onChange={(e) => setAm(e.target.value)}
            placeholder="e.g. የፊት ፓራውልት"
            className="font-ethiopic"
          />
        </Field>
        <Field label="Internal code (optional)">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. TOY-52119-0K010"
          />
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
        </Field>
        <label className="flex items-center gap-2 text-sm text-[color:var(--ink)]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-[color:var(--line-2)] accent-[color:var(--acc)]"
          />
<<<<<<< HEAD
          {tr("ንቁ — ለሰርቬየሮች ይታያል", "Active — visible to surveyors")}
=======
          <span>Active — visible to surveyors</span>
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
        </label>
      </div>
    </Modal>
  );
}

function StatusSwitch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={onChange}
      className={
        "relative inline-flex h-5 w-9 flex-none items-center rounded-full transition-colors " +
        (on ? "bg-[color:var(--success)]" : "bg-[color:var(--line-2)]")
      }
    >
      <span
        className={
          "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform " +
          (on ? "translate-x-4" : "translate-x-0.5")
        }
      />
    </button>
  );
}
