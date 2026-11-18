"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronUp, ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { StatusTag, type StatusTone } from "@/components/ui/StatusTag";
import type { AuditCtx } from "@/lib/audit-describe";

function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

type Row = {
  id: number;
  at: string;
  actor_id: string | null;
  actor_email: string | null;
  entity: string;
  entity_id: string;
  action: string;
  changes: unknown;
  diff: Record<string, { from: unknown; to: unknown }> | null;
  row_pk: Record<string, string> | null;
  ctx?: AuditCtx;
};

export function AuditLogTable({
  rows,
  locale,
  page,
  pageSize,
  total,
}: {
  rows: Row[];
  locale: string;
  page: number;
  pageSize: number;
  total: number;
}) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const toggle = (id: number) => {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpen(next);
  };

  const actionMeta: Record<
    string,
    { label: string; tone: StatusTone; icon: React.ReactNode }
  > = {
    INSERT: {
      label: tr("ተፈጠረ", "Created"),
      tone: "success",
      icon: <Plus className="h-3 w-3" />,
    },
    UPDATE: {
      label: tr("ተስተካክሏል", "Updated"),
      tone: "accent",
      icon: <Pencil className="h-3 w-3" />,
    },
    DELETE: {
      label: tr("ተሰርዟል", "Deleted"),
      tone: "danger",
      icon: <Trash2 className="h-3 w-3" />,
    },
  };

  return (
    <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">{tr("ጊዜ", "When")}</th>
              <th className="px-4 py-3 whitespace-nowrap">{tr("ተጠቃሚ", "Actor")}</th>
              <th className="px-4 py-3 whitespace-nowrap">{tr("እርምጃ", "Action")}</th>
              <th className="px-4 py-3 whitespace-nowrap">{tr("አካል", "Entity")}</th>
              <th className="w-24 px-4 py-3 text-right whitespace-nowrap">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--line)]">
            {(!rows || rows.length === 0) && (
              <tr>
                <td colSpan={5} className="px-4 py-14 text-center">
                  <div className="mx-auto flex max-w-sm flex-col items-center space-y-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
                      <ClipboardList className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-medium text-[color:var(--ink)]">
                      {tr("ምንም የኦዲት መዝገብ የለም", "No audit entries found")}
                    </p>
                  </div>
                </td>
              </tr>
            )}

            {rows?.map((r) => {
              const isOpen = open.has(r.id);
              const diffKeys = r.diff ? Object.keys(r.diff) : [];
              const meta = actionMeta[r.action] ?? {
                label: r.action,
                tone: "neutral" as StatusTone,
                icon: null,
              };

              return (
                <Fragment key={r.id}>
                  <tr className="transition-colors hover:bg-[color:var(--bg)]/60">
                    <td className="px-4 py-3 align-top font-mono text-xs tabular-nums text-[color:var(--mut)] whitespace-nowrap">
                      {new Date(r.at).toLocaleString(
                        locale === "am" ? "am-ET" : "en-GB",
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-[color:var(--ink)]">
                        {r.actor_email ?? tr("ሲስተም", "System")}
                      </div>
                      {r.actor_id && (
                        <div className="font-mono text-[11px] tabular-nums text-[color:var(--mut)]">
                          {r.actor_id.slice(0, 8)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <StatusTag tone={meta.tone} icon={meta.icon}>
                        {meta.label}
                      </StatusTag>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono text-xs font-medium text-[color:var(--ink)]">
                        {r.entity}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[color:var(--mut)]">
                        {r.entity_id.slice(0, 8)}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => toggle(r.id)}
                        icon={
                          isOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        {r.action === "UPDATE" && diffKeys.length > 0 ? (
                          <span className="tabular-nums">{diffKeys.length}</span>
                        ) : (
                          <span>{isOpen ? tr("ዝጋ", "Hide") : tr("ክፈት", "View")}</span>
                        )}
                      </Button>
                    </td>
                  </tr>

                  {isOpen && (
                    <tr className="bg-[color:var(--bg)]">
                      <td colSpan={5} className="px-6 py-4">
                        {r.action === "UPDATE" && r.diff && diffKeys.length > 0 ? (
                          <div className="space-y-2">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                              {tr("የተቀየሩ መስኮች", "Changed fields")}
                            </div>
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b border-[color:var(--line)] text-left text-[11px] font-medium text-[color:var(--mut)]">
                                  <th className="w-48 pb-1.5">{tr("መስክ", "Field")}</th>
                                  <th className="pb-1.5">{tr("ከ", "From")}</th>
                                  <th className="pb-1.5">{tr("ወደ", "To")}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[color:var(--line)]">
                                {Object.entries(r.diff || {}).map(
                                  ([field, { from, to }]) => (
                                    <tr key={field}>
                                      <td className="py-2 pr-3 font-mono font-semibold text-[color:var(--ink)]">
                                        {field}
                                      </td>
                                      <td className="py-2 pr-3 font-mono text-[color:var(--rep)]">
                                        {formatValue(from)}
                                      </td>
                                      <td className="py-2 font-mono text-[color:var(--success)]">
                                        {formatValue(to)}
                                      </td>
                                    </tr>
                                  ),
                                )}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                              {tr("ሙሉ መዝገብ", "Full record")}
                            </div>
                            <pre className="overflow-auto rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] p-3 font-mono text-[11px] leading-relaxed text-[color:var(--ink-2)]">
                              {JSON.stringify(r.changes || {}, null, 2)}
                            </pre>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-[color:var(--line)]">
        <Pagination page={page} pageSize={pageSize} total={total} />
      </div>
    </div>
  );
}
