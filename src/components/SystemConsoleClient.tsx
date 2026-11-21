"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  Download,
  FileJson,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import type { Locale } from "@/lib/i18n";
import type { ErrorLogEntry, ErrorLogSummary } from "@/lib/system/errorLog";
import {
  AwashBackupSchema,
  type AwashBackupPayload,
  type SystemHealthSnapshot,
  type SystemOverviewResponse,
} from "@/lib/system/types";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";

type TabKey = "health" | "errors" | "backup";

function formatUptime(totalSec: number): string {
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatBytes(bytes: number | null): string {
  if (bytes == null || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace("T", " ").slice(0, 19);
}

export function SystemConsoleClient({
  locale,
  initialHealth,
  initialErrors,
  initialSummary,
}: {
  locale: Locale;
  initialHealth: SystemHealthSnapshot;
  initialErrors: ErrorLogEntry[];
  initialSummary: ErrorLogSummary;
}) {
  const tr = useCallback(
    (am: string, en: string) => (locale === "am" ? am : en),
    [locale],
  );

  const [tab, setTab] = useState<TabKey>("health");
  const [health, setHealth] = useState<SystemHealthSnapshot>(initialHealth);
  const [errors, setErrors] = useState<ErrorLogEntry[]>(initialErrors);
  const [summary, setSummary] = useState<ErrorLogSummary>(initialSummary);
  const [refreshing, setRefreshing] = useState(false);

  // Error filter state
  const [levelFilter, setLevelFilter] = useState<"all" | "error" | "warn">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedErrorIds, setExpandedErrorIds] = useState<Record<string, boolean>>({});
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingErrors, setClearingErrors] = useState(false);

  // Backup / Restore state
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedBackup, setParsedBackup] = useState<AwashBackupPayload | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [lastRestoreResult, setLastRestoreResult] = useState<{
    restoredAt: string;
    mode: string;
    totalRows: number;
  } | null>(null);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/system/health", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to load system telemetry");
      }
      const data: SystemOverviewResponse = await res.json();
      setHealth(data.health);
      setErrors(data.errors);
      setSummary(data.errorSummary);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("መረጃ ማደስ አልተሳካም", "Failed to refresh telemetry"),
      );
    } finally {
      setRefreshing(false);
    }
  }, [tr]);

  const filteredErrors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return errors.filter((e) => {
      if (levelFilter !== "all" && e.level !== levelFilter) return false;
      if (!q) return true;
      return (
        e.message.toLowerCase().includes(q) ||
        e.source.toLowerCase().includes(q) ||
        (e.route ?? "").toLowerCase().includes(q) ||
        (e.userEmail ?? "").toLowerCase().includes(q) ||
        (e.stack ?? "").toLowerCase().includes(q)
      );
    });
  }, [errors, levelFilter, searchQuery]);

  const toggleErrorExpanded = (id: string) => {
    setExpandedErrorIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleClearErrors = async () => {
    setClearingErrors(true);
    try {
      const res = await fetch("/api/admin/system/errors", { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to clear error logs");
      }
      const data = await res.json();
      setErrors([]);
      setSummary(
        data.summary ?? { total: 0, errorCount: 0, warnCount: 0, latestAt: null },
      );
      toast.success(tr("የስህተት መዝገቦች ጸድተዋል", "Error logs cleared"));
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to clear logs");
    } finally {
      setClearingErrors(false);
    }
  };

  const handleExportErrorLogs = () => {
    const blob = new Blob([JSON.stringify(filteredErrors, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `awash-error-logs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    try {
      const res = await fetch("/api/admin/system/backup", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Backup generation failed");
      }
      const disposition = res.headers.get("content-disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] ?? `awash-survey-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(tr("የምትኬ ፋይል ወርዷል", "Backup file downloaded"));
      await refreshAll();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("ምትኬ መውሰድ አልተሳካም", "Backup download failed"),
      );
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleBackupFileSelected = async (file: File | null) => {
    setFileError(null);
    setParsedBackup(null);
    setSelectedFileName(file ? file.name : null);
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      setFileError(tr("ፋይሉ ከ50MB በላይ ነው", "Backup file exceeds 50 MB limit."));
      return;
    }

    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const validated = AwashBackupSchema.safeParse(json);
      if (!validated.success) {
        const issue = validated.error.issues[0];
        setFileError(
          `${tr("የምትኬ ፋይሉ ትክክል አይደለም", "Invalid backup file")}: ${issue?.path.join(".") || "root"} (${issue?.message ?? "schema mismatch"})`,
        );
        return;
      }
      setParsedBackup(validated.data);
    } catch {
      setFileError(
        tr(
          "ፋይሉን እንደ JSON ማንበብ አልተቻለም። ትክክለኛ የምትኬ ፋይል ይምረጡ።",
          "Unable to parse JSON file. Select a valid Awash Survey backup (.json).",
        ),
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!parsedBackup) return;
    setRestoring(true);
    try {
      const res = await fetch("/api/admin/system/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsedBackup),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Restore failed");
      }
      const totalRows = Object.values(data.counts ?? {}).reduce<number>(
        (sum, n) => sum + Number(n || 0),
        0,
      );
      setLastRestoreResult({
        restoredAt: data.restoredAt ?? new Date().toISOString(),
        mode: data.mode ?? health.database.mode,
        totalRows,
      });
      toast.success(
        tr("ዳታቤዙ ከምትኬ ፋይሉ በተሳካ ሁኔታ ተመልሷል", "Database restored from backup successfully"),
      );
      await refreshAll();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : tr("መመለስ አልተሳካም", "Database restore failed"),
      );
    } finally {
      setRestoring(false);
    }
  };

  const heapPct =
    health.runtime.memory.heapTotalMb > 0
      ? Math.min(
          100,
          Math.round(
            (health.runtime.memory.heapUsedMb / health.runtime.memory.heapTotalMb) *
              100,
          ),
        )
      : 0;

  const hostUsedMemMb = Math.max(
    0,
    Math.round((health.runtime.host.totalMemMb - health.runtime.host.freeMemMb) * 10) /
      10,
  );
  const hostMemPct =
    health.runtime.host.totalMemMb > 0
      ? Math.min(100, Math.round((hostUsedMemMb / health.runtime.host.totalMemMb) * 100))
      : 0;

  const tableRows: Array<{
    key: keyof SystemHealthSnapshot["counts"];
    label: string;
    detail?: string;
  }> = [
    {
      key: "survey_reports",
      label: tr("የሰርቬይ ሪፖርቶች (survey_reports)", "Survey Reports"),
      detail: `${health.breakdown.finalizedReports} finalized · ${health.breakdown.draftReports} draft · ${health.breakdown.voidReports} void`,
    },
    {
      key: "report_items",
      label: tr("የሪፖርት ዕቃዎች (report_items)", "Report Line Items"),
    },
    {
      key: "parts",
      label: tr("የመለዋወጫ ካታሎግ (parts)", "Parts Catalog"),
      detail: `${health.breakdown.activeParts} active`,
    },
    {
      key: "part_translations",
      label: tr("የመለዋወጫ ትርጉሞች (part_translations)", "Part Translations"),
    },
    {
      key: "branches",
      label: tr("ቅርንጫፎች (branches)", "Branches"),
      detail: `${health.breakdown.activeBranches} active`,
    },
    {
      key: "users",
      label: tr("ተጠቃሚዎች (users)", "Users"),
      detail: `${health.breakdown.activeUsers} active`,
    },
    {
      key: "report_counters",
      label: tr("የሪፖርት ቁጥር ቆጣሪዎች (report_counters)", "Report Number Counters"),
    },
    {
      key: "languages",
      label: tr("ቋንቋዎች (languages)", "Configured Languages"),
    },
    {
      key: "audit_log",
      label: tr("የኦዲት መዝገብ (audit_log)", "Audit Log Entries"),
    },
  ];

  return (
    <section className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
              {tr("የስርዓት ጤና፣ ስህተቶች እና ምትኬ", "System Health, Error Logs & Backup")}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--mut)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  health.status === "healthy"
                    ? "bg-[color:var(--success)]"
                    : "bg-[color:var(--warn)]"
                }`}
              />
              {health.status === "healthy"
                ? tr("ጤናማ", "Healthy")
                : tr("ትኩረት ያስፈልገዋል", "Attention Needed")}
            </span>
          </div>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              "የዳታቤዝ እና ሰርቨር ሁኔታን ይከታተሉ፣ የስርዓት ስህተቶችን ይመልከቱ፣ እንዲሁም ሙሉ ምትኬ ይውሰዱ ወይም ይመልሱ።",
              "Monitor runtime telemetry and database status, inspect captured application errors, and export or restore full backups.",
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={refreshAll}
            loading={refreshing}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            {tr("አድስ", "Refresh")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleDownloadBackup}
            loading={downloadingBackup}
            icon={<Download className="h-3.5 w-3.5" />}
          >
            {tr("ምትኬ አውርድ", "Download Backup")}
          </Button>
        </div>
      </header>

      {/* Top KPI Telemetry Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Database Engine */}
        <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
          <div className="flex items-center justify-between text-xs font-medium text-[color:var(--mut)]">
            <span>{tr("የዳታቤዝ ሞተር", "Database Engine")}</span>
            <Database className="h-4 w-4 text-[color:var(--acc-ink)]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold tracking-tight text-[color:var(--ink)]">
              {health.database.mode === "postgresql"
                ? "PostgreSQL"
                : tr("ጊዜያዊ ማህደረ ትውስታ", "In-Memory Fallback")}
            </span>
            <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
              {health.database.latencyMs} ms
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[color:var(--mut)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                health.database.status === "up"
                  ? "bg-[color:var(--success)]"
                  : health.database.status === "fallback"
                    ? "bg-[color:var(--warn)]"
                    : "bg-[color:var(--rep)]"
              }`}
            />
            <span>
              {health.database.status === "up"
                ? tr("ተገናኝቷል", "Connected")
                : health.database.status === "fallback"
                  ? health.database.configured
                    ? tr("ተጠባባቂ ሞድ (Postgres አልተገኘም)", "Fallback active (Postgres unreachable)")
                    : tr("የቅድመ እይታ ማህደር", "Sandbox store (no DATABASE_URL)")
                  : tr("ግንኙነት ተቋርጧል", "Disconnected")}
            </span>
          </div>
        </div>

        {/* Card 2: Process Uptime */}
        <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
          <div className="flex items-center justify-between text-xs font-medium text-[color:var(--mut)]">
            <span>{tr("የሰርቨር አገልግሎት ጊዜ", "Server Uptime")}</span>
            <Server className="h-4 w-4 text-[color:var(--acc-ink)]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-bold tabular-nums tracking-tight text-[color:var(--ink)]">
              {formatUptime(health.runtime.uptimeSeconds)}
            </span>
            <span className="font-mono text-xs text-[color:var(--mut)]">
              {health.runtime.nodeVersion}
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xs text-[color:var(--mut)]">
            PID {health.runtime.pid} · {health.runtime.host.cpuCount}{" "}
            {health.runtime.host.cpuCount === 1 ? "core" : "cores"} ({health.runtime.arch})
          </div>
        </div>

        {/* Card 3: Node Heap Memory */}
        <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
          <div className="flex items-center justify-between text-xs font-medium text-[color:var(--mut)]">
            <span>{tr("የማህደረ ትውስታ አጠቃቀም", "Heap & Memory")}</span>
            <Cpu className="h-4 w-4 text-[color:var(--acc-ink)]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-bold tabular-nums tracking-tight text-[color:var(--ink)]">
              {health.runtime.memory.heapUsedMb} MB
            </span>
            <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
              / {health.runtime.memory.heapTotalMb} MB ({heapPct}%)
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--surface-subtle)]">
            <div
              className={`h-full transition-all ${
                heapPct > 85
                  ? "bg-[color:var(--rep)]"
                  : heapPct > 70
                    ? "bg-[color:var(--warn)]"
                    : "bg-[color:var(--acc)]"
              }`}
              style={{ width: `${heapPct}%` }}
            />
          </div>
        </div>

        {/* Card 4: Captured Error Logs */}
        <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
          <div className="flex items-center justify-between text-xs font-medium text-[color:var(--mut)]">
            <span>{tr("የተመዘገቡ ስህተቶች", "Captured Errors")}</span>
            <ShieldAlert
              className={`h-4 w-4 ${
                summary.errorCount > 0 ? "text-[color:var(--rep)]" : "text-[color:var(--success)]"
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-lg font-bold tabular-nums tracking-tight text-[color:var(--ink)]">
              {summary.errorCount}
            </span>
            <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
              {summary.warnCount} {tr("ማስጠንቀቂያዎች", summary.warnCount === 1 ? "warning" : "warnings")}
            </span>
          </div>
          <div className="mt-1.5 truncate font-mono text-xs text-[color:var(--mut)]">
            {summary.latestAt
              ? `${tr("መጨረሻ፡", "Latest:")} ${formatDateTime(summary.latestAt)}`
              : tr("ከተነሳ ጀምሮ ስህተት አልተመዘገበም", "No errors since startup")}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label={tr("የስርዓት ክፍሎች", "System console sections")}
        className="flex flex-wrap items-center gap-1 border-b border-[color:var(--line)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "health"}
          onClick={() => setTab("health")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "health"
              ? "border-[color:var(--acc-ink)] text-[color:var(--acc-ink)]"
              : "border-transparent text-[color:var(--mut)] hover:text-[color:var(--ink)]"
          }`}
        >
          <Activity className="h-4 w-4" />
          <span>{tr("የስርዓት ጤና", "System Health")}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "errors"}
          onClick={() => setTab("errors")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "errors"
              ? "border-[color:var(--acc-ink)] text-[color:var(--acc-ink)]"
              : "border-transparent text-[color:var(--mut)] hover:text-[color:var(--ink)]"
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          <span>{tr("የስህተት መዝገቦች", "Error Logs")}</span>
          <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
            ({summary.total})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "backup"}
          onClick={() => setTab("backup")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "backup"
              ? "border-[color:var(--acc-ink)] text-[color:var(--acc-ink)]"
              : "border-transparent text-[color:var(--mut)] hover:text-[color:var(--ink)]"
          }`}
        >
          <HardDrive className="h-4 w-4" />
          <span>{tr("ምትኬ እና መመለሻ", "Backup & Restore")}</span>
        </button>
      </div>

      {/* TAB 1: SYSTEM HEALTH */}
      {tab === "health" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left column: Readiness & Host telemetry */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]">
              <div className="flex items-center justify-between border-b border-[color:var(--line)] pb-3">
                <h2 className="text-sm font-semibold text-[color:var(--ink)]">
                  {tr("የአካባቢ እና ፋይል ዝግጁነት", "Environment & Asset Checks")}
                </h2>
                <span className="font-mono text-[11px] text-[color:var(--mut)]">
                  {formatDateTime(health.checkedAt)}
                </span>
              </div>

              <dl className="mt-3 divide-y divide-[color:var(--line)] text-sm">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[color:var(--ink-2)]">
                    {tr("የኢትዮጵያዊ ፊደል (Noto Sans Ethiopic)", "PDF Ethiopic Font")}
                  </dt>
                  <dd className="flex items-center gap-1.5 font-medium">
                    {health.checks.ethiopicFontPresent ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[color:var(--success)]" />
                        <span className="text-[color:var(--success)]">{tr("አለ", "Ready")}</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-[color:var(--rep)]" />
                        <span className="text-[color:var(--rep)]">{tr("ጠፍቷል", "Missing")}</span>
                      </>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[color:var(--ink-2)]">
                    {tr("የድርጅት ሎጎ (public/logo.jpg)", "Company Logo Asset")}
                  </dt>
                  <dd className="flex items-center gap-1.5 font-medium">
                    {health.checks.logoPresent ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[color:var(--success)]" />
                        <span className="text-[color:var(--success)]">{tr("አለ", "Ready")}</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-[color:var(--rep)]" />
                        <span className="text-[color:var(--rep)]">{tr("ጠፍቷል", "Missing")}</span>
                      </>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[color:var(--ink-2)]">
                    {tr("ኦፊሴላዊ ማህተም (public/stamp.png)", "Official Stamp Asset")}
                  </dt>
                  <dd className="flex items-center gap-1.5 font-medium">
                    {health.checks.stampPresent ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[color:var(--success)]" />
                        <span className="text-[color:var(--success)]">{tr("አለ", "Ready")}</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-[color:var(--warn)]" />
                        <span className="text-[color:var(--warn)]">{tr("የለም", "Optional")}</span>
                      </>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[color:var(--ink-2)]">
                    {tr("AUTH_SECRET ቁልፍ", "Custom AUTH_SECRET")}
                  </dt>
                  <dd className="flex items-center gap-1.5 font-medium">
                    {health.checks.authSecretCustom ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[color:var(--success)]" />
                        <span className="text-[color:var(--success)]">{tr("ተዋቅሯል", "Configured")}</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-[color:var(--warn)]" />
                        <span className="text-[color:var(--warn)]">{tr("ነባሪ ቁልፍ", "Fallback Secret")}</span>
                      </>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[color:var(--ink-2)]">
                    {tr("የSQL መቆጣጠሪያ", "SQL Admin Console")}
                  </dt>
                  <dd className="font-mono text-xs text-[color:var(--ink)]">
                    {health.checks.sqlConsoleEnabled
                      ? tr("ክፍት", "ENABLED")
                      : tr("ዝግ", "DISABLED")}
                  </dd>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[color:var(--ink-2)]">
                    {tr("ምትኬ እና መመለሻ", "Backup & Restore")}
                  </dt>
                  <dd className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="h-4 w-4 text-[color:var(--success)]" />
                    <span className="text-[color:var(--success)]">{tr("ዝግጁ", "Ready")}</span>
                  </dd>
                </div>

                {health.database.mode === "postgresql" && (
                  <>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[color:var(--ink-2)]">
                        {tr("የPostgreSQL መጠን", "PostgreSQL Database Size")}
                      </dt>
                      <dd className="font-mono text-xs tabular-nums text-[color:var(--ink)]">
                        {formatBytes(health.database.databaseSizeBytes)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[color:var(--ink-2)]">
                        {tr("የተተገበሩ ማይግሬሽኖች", "Applied Migrations")}
                      </dt>
                      <dd className="font-mono text-xs tabular-nums text-[color:var(--ink)]">
                        {health.database.migrationsApplied ?? "—"}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </div>

            <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]">
              <h2 className="border-b border-[color:var(--line)] pb-3 text-sm font-semibold text-[color:var(--ink)]">
                {tr("የሰርቨር ሃብት መለኪያዎች", "Host & Process Resources")}
              </h2>
              <dl className="mt-3 divide-y divide-[color:var(--line)] text-sm">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[color:var(--mut)]">RSS Memory</dt>
                  <dd className="font-mono text-xs tabular-nums text-[color:var(--ink)]">
                    {health.runtime.memory.rssMb} MB
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[color:var(--mut)]">Host RAM</dt>
                  <dd className="font-mono text-xs tabular-nums text-[color:var(--ink)]">
                    {hostUsedMemMb} / {health.runtime.host.totalMemMb} MB ({hostMemPct}%)
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[color:var(--mut)]">1m Load Average</dt>
                  <dd className="font-mono text-xs tabular-nums text-[color:var(--ink)]">
                    {health.runtime.host.loadAvg1m}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-[color:var(--mut)]">OS Platform</dt>
                  <dd className="font-mono text-xs text-[color:var(--ink)]">
                    {health.runtime.platform} ({health.runtime.arch})
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Right column: Database Table Inventory */}
          <div className="lg:col-span-7">
            <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
              <div className="flex items-center justify-between border-b border-[color:var(--line)] px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-[color:var(--ink)]">
                    {tr("የዳታቤዝ ሰንጠረዥ ቆጠራ", "Database Table Inventory")}
                  </h2>
                  <p className="mt-0.5 text-xs text-[color:var(--mut)]">
                    {tr(
                      "በስርዓቱ ውስጥ የሚገኙ የቀጥታ መረጃዎች ብዛት።",
                      "Live row counts across all schema tables.",
                    )}
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
                  {Object.values(health.counts)
                    .reduce((s, n) => s + n, 0)
                    .toLocaleString()}{" "}
                  {tr("ጠቅላላ መዝገቦች", "total rows")}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                      <th className="px-5 py-2.5">{tr("ሰንጠረዥ", "Table")}</th>
                      <th className="px-5 py-2.5">{tr("ዝርዝር", "Breakdown")}</th>
                      <th className="px-5 py-2.5 text-right">{tr("መዝገቦች", "Rows")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--line)]">
                    {tableRows.map((row) => (
                      <tr
                        key={row.key}
                        className="hover:bg-[color:var(--surface-subtle)]/50"
                      >
                        <td className="px-5 py-3 font-medium text-[color:var(--ink)]">
                          <div>{row.label}</div>
                          <div className="font-mono text-[11px] text-[color:var(--mut)]">
                            {row.key}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-xs text-[color:var(--mut)]">
                          {row.detail ?? "—"}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-sm font-semibold tabular-nums text-[color:var(--ink)]">
                          {health.counts[row.key].toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ERROR LOGS */}
      {tab === "errors" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Severity selector */}
              <div className="inline-flex rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5 text-xs font-medium">
                {(["all", "error", "warn"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`rounded-[var(--r-sm)] px-3 py-1.5 transition-colors ${
                      levelFilter === lvl
                        ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                        : "text-[color:var(--mut)] hover:text-[color:var(--ink)]"
                    }`}
                  >
                    {lvl === "all"
                      ? `${tr("ሁሉም", "All")} (${summary.total})`
                      : lvl === "error"
                        ? `${tr("ስህተቶች", "Errors")} (${summary.errorCount})`
                        : `${tr("ማስጠንቀቂያዎች", "Warnings")} (${summary.warnCount})`}
                  </button>
                ))}
              </div>

              {/* Search box */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--mut)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr("በመልዕክት፣ ምንጭ ወይም መስመር ፈልግ…", "Search message, source, or route…")}
                  className="h-9 w-64 rounded-[var(--r)] border border-[color:var(--line-2)] bg-[color:var(--card)] pl-8 pr-3 text-xs text-[color:var(--ink)] placeholder:text-[color:var(--mut)] focus:border-[color:var(--acc-ink)]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExportErrorLogs}
                disabled={filteredErrors.length === 0}
                icon={<FileJson className="h-3.5 w-3.5" />}
              >
                {tr("JSON አውርድ", "Export JSON")}
              </Button>
              <Button
                variant="outline-danger"
                size="sm"
                onClick={() => setClearConfirmOpen(true)}
                disabled={summary.total === 0}
                loading={clearingErrors}
                icon={<Trash2 className="h-3.5 w-3.5" />}
              >
                {tr("መዝገብ አጽዳ", "Clear Logs")}
              </Button>
            </div>
          </div>

          <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
            {filteredErrors.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <CheckCircle2 className="h-8 w-8 text-[color:var(--success)]" />
                <p className="mt-3 text-sm font-semibold text-[color:var(--ink)]">
                  {summary.total === 0
                    ? tr("ምንም የተመዘገበ ስህተት የለም", "No application errors recorded")
                    : tr("ከፍለጋዎ ጋር የሚመሳሰል ስህተት አልተገኘም", "No matching error logs")}
                </p>
                <p className="mt-1 max-w-md text-xs text-[color:var(--mut)]">
                  {tr(
                    "የሰርቨር፣ የዳታቤዝ እና የመተግበሪያ ስህተቶች ሲከሰቱ እዚህ በራስ-ሰር ይታያሉ።",
                    "Unhandled server request errors, database failures, backup errors, and client crashes appear here automatically.",
                  )}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[color:var(--line)]">
                {filteredErrors.map((entry) => {
                  const isExpanded = Boolean(expandedErrorIds[entry.id]);
                  const hasDetail = Boolean(entry.stack || entry.meta);
                  return (
                    <div key={entry.id} className="p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 font-mono font-semibold uppercase ${
                                entry.level === "error"
                                  ? "text-[color:var(--rep)]"
                                  : "text-[color:var(--warn)]"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  entry.level === "error"
                                    ? "bg-[color:var(--rep)]"
                                    : "bg-[color:var(--warn)]"
                                }`}
                              />
                              {entry.level}
                            </span>
                            <span className="font-mono text-[color:var(--mut)]">
                              {formatDateTime(entry.timestamp)}
                            </span>
                            <span className="font-mono text-[color:var(--acc-ink)]">
                              [{entry.source}]
                            </span>
                            {entry.route && (
                              <span className="font-mono text-[color:var(--ink-2)]">
                                {entry.route}
                              </span>
                            )}
                            {entry.userEmail && (
                              <span className="text-[color:var(--mut)]">
                                · {entry.userEmail}
                              </span>
                            )}
                          </div>
                          <p className="break-words text-sm font-medium text-[color:var(--ink)]">
                            {entry.message}
                          </p>
                        </div>

                        {hasDetail && (
                          <button
                            type="button"
                            onClick={() => toggleErrorExpanded(entry.id)}
                            className="inline-flex items-center gap-1 rounded-[var(--r-sm)] border border-[color:var(--line)] px-2.5 py-1 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)]"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                            <span>{tr("ዝርዝር", "Trace")}</span>
                          </button>
                        )}
                      </div>

                      {isExpanded && hasDetail && (
                        <div className="mt-3 space-y-2 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-3">
                          {entry.stack && (
                            <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[color:var(--ink-2)]">
                              {entry.stack}
                            </pre>
                          )}
                          {entry.meta && (
                            <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[11px] text-[color:var(--mut)]">
                              {JSON.stringify(entry.meta, null, 2)}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BACKUP & RESTORE */}
      {tab === "backup" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Backup Card */}
          <div className="flex flex-col justify-between rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-6 shadow-[var(--shadow-xs)]">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--r)] border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]">
                  <Download className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[color:var(--ink)]">
                    {tr("ሙሉ የዳታቤዝ ምትኬ ውሰድ", "Take Full System Backup")}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[color:var(--mut)]">
                    {tr(
                      "ሁሉንም የሰርቬይ ሪፖርቶች፣ የመለዋወጫ ካታሎግ፣ ቅርንጫፎች፣ ተጠቃሚዎች እና የኦዲት መዝገቦች በአንድ ደህንነቱ የተጠበቀ JSON ፋይል ያወርዳል።",
                      "Exports a complete snapshot of all 9 schema tables (reports, line items, parts catalog, translations, branches, users, counters, languages, and audit log) as a portable JSON archive.",
                    )}
                  </p>
                </div>
              </div>

              <div className="rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                  {tr("በምትኬው የሚካተቱ መዝገቦች", "Snapshot Contents")}
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[color:var(--ink-2)]">Reports</span>
                    <span className="font-mono tabular-nums font-semibold text-[color:var(--ink)]">
                      {health.counts.survey_reports.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[color:var(--ink-2)]">Report Items</span>
                    <span className="font-mono tabular-nums font-semibold text-[color:var(--ink)]">
                      {health.counts.report_items.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[color:var(--ink-2)]">Parts</span>
                    <span className="font-mono tabular-nums font-semibold text-[color:var(--ink)]">
                      {health.counts.parts.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[color:var(--ink-2)]">Branches</span>
                    <span className="font-mono tabular-nums font-semibold text-[color:var(--ink)]">
                      {health.counts.branches.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[color:var(--ink-2)]">Users</span>
                    <span className="font-mono tabular-nums font-semibold text-[color:var(--ink)]">
                      {health.counts.users.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[color:var(--ink-2)]">Audit Entries</span>
                    <span className="font-mono tabular-nums font-semibold text-[color:var(--ink)]">
                      {health.counts.audit_log.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-[color:var(--line)] pt-4">
              <span className="font-mono text-xs text-[color:var(--mut)]">
                {tr("ምንጭ፡", "Engine:")} {health.database.mode.toUpperCase()}
              </span>
              <Button
                variant="primary"
                size="md"
                onClick={handleDownloadBackup}
                loading={downloadingBackup}
                icon={<Download className="h-4 w-4" />}
              >
                {tr("የምትኬ ፋይል አውርድ (.json)", "Download Backup (.json)")}
              </Button>
            </div>
          </div>

          {/* Restore Card */}
          <div className="flex flex-col justify-between rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-6 shadow-[var(--shadow-xs)]">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--r)] border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] text-[color:var(--warn)]">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[color:var(--ink)]">
                    {tr("ከምትኬ ፋይል መልስ", "Restore from Backup File")}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[color:var(--mut)]">
                    {tr(
                      "ቀደም ብለው የወሰዱትን የምትኬ JSON ፋይል በመምረጥ ዳታቤዙን ወደ ቀድሞ ሁኔታው ይመልሱ። ከመተግበሩ በፊት ቅድመ-እይታ እና ማረጋገጫ ይጠየቃሉ።",
                      "Upload a previously exported Awash Survey JSON backup file. All table records are validated before replacing current data inside a single atomic transaction.",
                    )}
                  </p>
                </div>
              </div>

              {/* File picker box */}
              <div className="rounded-[var(--r)] border border-dashed border-[color:var(--line-2)] bg-[color:var(--surface-subtle)]/70 p-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    void handleBackupFileSelected(file);
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[color:var(--ink)]">
                      {selectedFileName
                        ? selectedFileName
                        : tr("ምንም ፋይል አልተመረጠም", "No backup file selected")}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[color:var(--mut)]">
                      {tr("የተፈቀደ ቅርጸት: awash-survey-backup-*.json", "Accepted format: awash-survey-backup-*.json")}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    icon={<Upload className="h-3.5 w-3.5" />}
                  >
                    {tr("ፋይል ምረጥ", "Choose File")}
                  </Button>
                </div>
              </div>

              {fileError && (
                <div className="rounded-[var(--r)] border border-[color:var(--rep-line)] bg-[color:var(--rep-2)] px-3.5 py-2.5 text-xs font-medium text-[color:var(--rep)]">
                  {fileError}
                </div>
              )}

              {parsedBackup && (
                <div className="rounded-[var(--r)] border border-[color:var(--acc-line)] bg-[color:var(--acc-2)]/60 p-4 text-xs">
                  <div className="flex items-center justify-between font-semibold text-[color:var(--ink)]">
                    <span>{tr("የተረጋገጠ የምትኬ ፋይል", "Validated Backup Archive")}</span>
                    <span className="font-mono uppercase text-[color:var(--acc-ink)]">
                      v{parsedBackup.version} · {parsedBackup.sourceMode ?? "snapshot"}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[color:var(--mut)]">
                    {tr("የተፈጠረበት:", "Created:")} {formatDateTime(parsedBackup.createdAt)}
                    {parsedBackup.createdBy?.email
                      ? ` · ${parsedBackup.createdBy.email}`
                      : ""}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[color:var(--acc-line)] pt-2.5 font-mono">
                    <div>
                      <span className="text-[color:var(--mut)]">Reports: </span>
                      <span className="font-semibold text-[color:var(--ink)]">
                        {parsedBackup.tables.survey_reports.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[color:var(--mut)]">Items: </span>
                      <span className="font-semibold text-[color:var(--ink)]">
                        {parsedBackup.tables.report_items.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[color:var(--mut)]">Parts: </span>
                      <span className="font-semibold text-[color:var(--ink)]">
                        {parsedBackup.tables.parts.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[color:var(--mut)]">Branches: </span>
                      <span className="font-semibold text-[color:var(--ink)]">
                        {parsedBackup.tables.branches.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[color:var(--mut)]">Users: </span>
                      <span className="font-semibold text-[color:var(--ink)]">
                        {parsedBackup.tables.users.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-[color:var(--mut)]">Audit: </span>
                      <span className="font-semibold text-[color:var(--ink)]">
                        {parsedBackup.tables.audit_log.length}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {lastRestoreResult && (
                <div className="rounded-[var(--r)] border border-[color:var(--success-line)] bg-[color:var(--success-2)] px-3.5 py-2.5 text-xs text-[color:var(--success)]">
                  {tr("መመለስ ተጠናቋል፡", "Restore completed:")}{" "}
                  <span className="font-mono font-semibold">
                    {lastRestoreResult.totalRows.toLocaleString()} rows
                  </span>{" "}
                  ({lastRestoreResult.mode}) · {formatDateTime(lastRestoreResult.restoredAt)}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-[color:var(--line)] pt-4">
              <span className="text-[11px] text-[color:var(--mut)]">
                {tr(
                  "አሁን ያለው ውሂብ በምትኬው ይተካል።",
                  "Replaces current table rows transactionally.",
                )}
              </span>
              <Button
                variant="danger"
                size="md"
                disabled={!parsedBackup}
                loading={restoring}
                onClick={() => setRestoreConfirmOpen(true)}
                icon={<RotateCcw className="h-4 w-4" />}
              >
                {tr("ዳታቤዝ መልስ", "Restore Database")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm clear logs */}
      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          void handleClearErrors();
        }}
        title={tr("የስህተት መዝገቦችን አጽዳ?", "Clear Error Logs?")}
        message={tr(
          "ይህ የተመዘገቡ የስርዓት ስህተቶችን እና ማስጠንቀቂያዎችን ከመዝገቡ ያጸዳል።",
          "This removes all captured runtime error and warning entries from the live error buffer.",
        )}
        confirmLabel={tr("አጽዳ", "Clear Logs")}
        cancelLabel={tr("ተወው", "Cancel")}
        danger
      />

      {/* Confirm database restore */}
      <ConfirmDialog
        open={restoreConfirmOpen}
        onClose={() => setRestoreConfirmOpen(false)}
        onConfirm={() => {
          void handleConfirmRestore();
        }}
        title={tr("ዳታቤዙን ከምትኬ ፋይል ይመልሱ?", "Restore Database from Backup?")}
        message={
          parsedBackup
            ? tr(
                `ይህ አሁን ያሉትን መረጃዎች በሙሉ በተመረጠው ምትኬ (${parsedBackup.tables.survey_reports.length} ሪፖርቶች፣ ${parsedBackup.tables.users.length} ተጠቃሚዎች) ይተካል። እርግጠኛ ነዎት?`,
                `This will replace current application records with the uploaded backup snapshot (${parsedBackup.tables.survey_reports.length} reports, ${parsedBackup.tables.parts.length} parts, ${parsedBackup.tables.users.length} users). Proceed?`,
              )
            : ""
        }
        confirmLabel={tr("አዎ፣ መልስ", "Yes, Restore Backup")}
        cancelLabel={tr("ተወው", "Cancel")}
        danger
      />
    </section>
  );
}
