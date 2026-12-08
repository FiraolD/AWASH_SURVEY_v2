"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  RefreshCw,
  Trash2,
  Unlock,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";
import { Modal } from "@/components/ui/Modal";
import { StatusTag } from "@/components/ui/StatusTag";
import {
  analyzeSql,
  runSql,
  runPendingMigration,
  type SqlRunResult,
  type MigrationFile,
} from "@/server/actions/sql";

export function SqlConsole({
  locale,
  migrations,
}: {
  locale: string;
  migrations: MigrationFile[];
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const [sql, setSql] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  const [result, setResult] = useState<SqlRunResult | null>(null);
  const [confirming, setConfirming] = useState<{
    dangerous: boolean;
    message: string;
  } | null>(null);
  const [running, setRunning] = useState(false);

  const execute = (confirmDestructive = false) => {
    if (!sql.trim()) {
      toast.error(tr("SQL ያስገቡ", "Enter SQL"));
      return;
    }
    setRunning(true);
    start(async () => {
      try {
        const r = await runSql({ text: sql, readOnly, confirmDestructive });
        setResult(r);
        if (r.ok) {
          toast.success(
            tr(`ተጠናቅቋል · ${r.durationMs}ms`, `Done · ${r.durationMs}ms`),
          );
        } else {
          toast.error(tr("ጥያቄው አልተሳካም", "Query failed"));
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Error");
      } finally {
        setRunning(false);
        setConfirming(null);
      }
    });
  };

  const tryExecute = async () => {
    if (!sql.trim()) {
      toast.error(tr("SQL ያስገቡ", "Enter SQL"));
      return;
    }
    const analysis = await analyzeSql(sql);
    if (!readOnly && (analysis.destructive || analysis.deleteAll)) {
      setConfirming({
        dangerous: true,
        message: analysis.deleteAll
          ? tr(
              "ይህ ጥያቄ ሁሉንም ረድፎች ሊያጠፋ ይችላል። መቀጠል?",
              "This query may delete every row in a table. Continue?",
            )
          : tr(
              "ይህ ጥያቄ ዳታቤዙን ይቀይራል። መቀጠል?",
              "This query will modify the database. Continue?",
            ),
      });
      return;
    }
    execute();
  };

  const applyMigration = (name: string) => {
    setRunning(true);
    start(async () => {
      try {
        const result = await runPendingMigration(name);
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(tr(`"${name}" ተጠቅሟል`, `"${name}" applied`));
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Migration failed");
      } finally {
        setRunning(false);
      }
    });
  };

  const pending = migrations.filter((m) => !m.applied && !m.blockedReason);

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-6 shadow-[var(--shadow-xs)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[color:var(--ink)]">
              {tr("ማይግሬሽኖች", "Schema Migrations")}
            </h2>
            <p className="mt-0.5 text-xs text-[color:var(--mut)]">
              {tr(
                "ከdb/migrations የተነበቡ። ያልተጠቀሙትን ብቻ ከዚህ ማስኬድ ይችላሉ።",
                "Loaded from db/migrations. Only pending migrations can be applied.",
              )}
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => router.refresh()}
          >
            {tr("አድስ", "Refresh")}
          </Button>
        </div>

        <ul className="divide-y divide-[color:var(--line)] border-t border-[color:var(--line)]">
          {migrations.map((m) => (
            <li key={m.name} className="flex items-center gap-3 py-2.5 text-sm">
              {m.applied ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[color:var(--success)]" />
              ) : m.blockedReason ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-[color:var(--warn)]" />
              ) : (
                <Clock className="h-4 w-4 shrink-0 text-[color:var(--warn)]" />
              )}
              <span className="flex-1 font-mono text-xs text-[color:var(--ink)]">
                {m.name}
                {m.blockedReason && (
                  <span className="mt-1 block font-sans text-xs text-[color:var(--warn)]">
                    {tr(
                      "መሠረታዊ ስኪማው አስቀድሞ አለ፤ ይህን ማይግሬሽን እንደገና አያስኪዱ። የማይግሬሽን ታሪክና ስኪማው መመሳሰል አለባቸው።",
                      "Baseline schema objects already exist. Do not replay this migration; reconcile the migration history and schema first.",
                    )}
                  </span>
                )}
              </span>
              {m.applied ? (
                <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
                  {m.appliedAt
                    ? new Date(m.appliedAt).toLocaleString(
                        locale === "am" ? "am-ET" : "en-GB",
                      )
                    : tr("ተጠቅሟል", "Applied")}
                </span>
              ) : m.blockedReason ? (
                <span className="text-xs font-medium text-[color:var(--warn)]">
                  {tr("የታገደ", "Blocked")}
                </span>
              ) : (
                <Button
                  variant="primary"
                  size="xs"
                  disabled={running}
                  onClick={() => applyMigration(m.name)}
                >
                  {tr("አስኪድ", "Apply")}
                </Button>
              )}
            </li>
          ))}
          {migrations.length === 0 && (
            <li className="py-8 text-center text-sm text-[color:var(--mut)]">
              {tr("ምንም ማይግሬሽን አልተገኘም", "No migrations found")}
            </li>
          )}
        </ul>

        {pending.length > 0 && (
          <p className="mt-3 rounded-[var(--r)] border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] px-3 py-2 text-xs font-medium tabular-nums text-[color:var(--warn)]">
            {tr(
              `${pending.length} ማይግሬሽኖች በመጠበቅ ላይ ናቸው።`,
              `${pending.length} migration${pending.length === 1 ? "" : "s"} pending.`,
            )}
          </p>
        )}
      </section>

      <section className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-6 shadow-[var(--shadow-xs)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[color:var(--ink)]">
              {tr("SQL ኮንሶል", "SQL Query Editor")}
            </h2>
            <p className="mt-0.5 text-xs text-[color:var(--mut)]">
              {readOnly
                ? tr(
                    "በንባብ-ብቻ ሁኔታ። ምንም ለውጥ አይቀመጥም።",
                    "Read-only mode. Mutations are rolled back or rejected.",
                  )
                : tr(
                    "የመጻፍ ሁኔታ። ለውጦች ይቀመጣሉ።",
                    "Write mode enabled. Changes are committed to the database.",
                  )}
            </p>
          </div>
          <label
            className={
              "inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors " +
              (readOnly
                ? "border-[color:var(--line-2)] bg-[color:var(--bg)] text-[color:var(--ink-2)]"
                : "border-[color:var(--rep-line)] bg-[color:var(--rep-2)] text-[color:var(--rep)]")
            }
          >
            <input
              type="checkbox"
              checked={!readOnly}
              onChange={(e) => setReadOnly(!e.target.checked)}
              className="sr-only"
            />
            {readOnly ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Unlock className="h-3.5 w-3.5" />
            )}
            <span>
              {readOnly
                ? tr("ንባብ ብቻ", "Read-only")
                : tr("መጻፍ ተከፍቷል", "Write enabled")}
            </span>
          </label>
        </div>

        <textarea
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              tryExecute();
            }
          }}
          rows={9}
          spellCheck={false}
          placeholder={"SELECT * FROM survey_reports LIMIT 10;"}
          className="w-full resize-y rounded-[var(--r)] border border-[color:var(--line-2)] bg-[#0f172a] p-3.5 font-mono text-[13px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-[color:var(--acc-ink)] focus:outline-none focus:ring-2 focus:ring-[color:var(--acc-ring)]"
        />

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[color:var(--mut)]">
            {tr(
              "Ctrl+Enter ለማስኬድ · አንድ ወይም ብዙ SQL ጥያቄዎች",
              "Ctrl+Enter to run · single statement or multiple",
            )}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => {
                setSql("");
                setResult(null);
              }}
            >
              {tr("አጽዳ", "Clear")}
            </Button>
            <Button
              variant={readOnly ? "primary" : "danger"}
              size="sm"
              icon={<Play className="h-3.5 w-3.5" />}
              onClick={tryExecute}
              loading={running}
            >
              {readOnly
                ? tr("አስኪድ", "Run query")
                : tr("አስኪድ (መጻፍ)", "Run (write)")}
            </Button>
          </div>
        </div>
      </section>

      {result && (
        <section className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
          <div
            className={
              "flex items-center justify-between border-b px-5 py-3 " +
              (result.ok
                ? "border-[color:var(--success-line)] bg-[color:var(--success-2)]"
                : "border-[color:var(--rep-line)] bg-[color:var(--rep-2)]")
            }
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusTag
                tone={result.ok ? "success" : "danger"}
                icon={
                  result.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5" />
                  )
                }
              >
                {result.ok
                  ? tr("ተጠናቅቋል", "Succeeded")
                  : tr("አልተሳካም", "Failed")}
              </StatusTag>
              <span className="font-mono text-xs tabular-nums text-[color:var(--ink-2)]">
                {result.durationMs}ms ·{" "}
                {result.readOnly
                  ? tr("ንባብ ብቻ", "read-only")
                  : tr("መጻፍ", "write")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="text-xs font-medium text-[color:var(--mut)] hover:text-[color:var(--ink)]"
            >
              {tr("ዝጋ", "Dismiss")}
            </button>
          </div>

          {!result.ok && (
            <div className="p-5">
              <pre className="whitespace-pre-wrap font-mono text-xs text-[color:var(--rep)]">
                {result.error}
              </pre>
            </div>
          )}

          {result.ok && result.resultSets.length === 0 && (
            <div className="p-5 text-sm text-[color:var(--mut)]">
              {tr("ምንም ውጤት የለም", "No output")}
            </div>
          )}

          {result.ok &&
            result.resultSets.map((rs, i) => (
              <div
                key={i}
                className="border-t border-[color:var(--line)] first:border-t-0"
              >
                <div className="flex items-center gap-3 bg-[color:var(--bg)] px-5 py-2 text-xs">
                  <span className="font-mono font-semibold text-[color:var(--acc-ink)]">
                    {rs.command}
                  </span>
                  <span className="tabular-nums text-[color:var(--mut)]">
                    {rs.rowCount}{" "}
                    {tr("ረድፎች", rs.rowCount === 1 ? "row" : "rows")}
                  </span>
                </div>
                {rs.rows.length > 0 ? (
                  <div className="max-h-[60vh] overflow-auto">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-[color:var(--bg)] text-left uppercase tracking-wide text-[color:var(--mut)]">
                        <tr>
                          {rs.columns.map((c) => (
                            <th
                              key={c}
                              className="border-b border-[color:var(--line)] px-3 py-2 font-mono whitespace-nowrap"
                            >
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rs.rows.map((row, ri) => (
                          <tr key={ri} className="hover:bg-[color:var(--bg)]/50">
                            {rs.columns.map((c) => (
                              <td
                                key={c}
                                className="border-b border-[color:var(--line)] px-3 py-1.5 font-mono"
                              >
                                {formatCell(row[c])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="px-5 py-4 text-xs text-[color:var(--mut)]">
                    {tr("ምንም ረድፍ አልተመለሰም", "No rows returned")}
                  </div>
                )}
              </div>
            ))}
        </section>
      )}

      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={tr("ማረጋገጫ ያስፈልጋል", "Confirmation required")}
        width="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirming(null)}
            >
              {tr("ሰርዝ", "Cancel")}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => execute(true)}
              loading={running}
            >
              {tr("አዎ፣ አስኪድ", "Yes, run it")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[color:var(--ink-2)]">{confirming?.message}</p>
      </Modal>
    </div>
  );
}

function formatCell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}