"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  Loader2,
  Package,
  Printer,
  Recycle,
  RotateCcw,
  SlidersHorizontal,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/Toast";
import { EXPORT_LIMITS, getExportMaxForFormat } from "@/lib/export/limits";
import type { ExportReportType, ExportResult } from "@/server/queries/reports";

type BranchOption = {
  id: number;
  code: string;
  names: Record<string, string>;
};

type SurveyorOption = {
  id: string;
  fullName: string;
  role: string;
};

type FilterState = {
  dateFrom: string;
  dateTo: string;
  branchId: string;
  surveyorId: string;
  coverage: string;
  reportNo: string;
  plate: string;
  chassis: string;
  vehicleType: string;
  model: string;
  yearFrom: string;
  yearTo: string;
  hasSalvage: "all" | "yes" | "no";
  sortBy: "date_desc" | "date_asc" | "report_no_asc" | "report_no_desc";
};

const EMPTY_FILTERS: FilterState = {
  dateFrom: "",
  dateTo: "",
  branchId: "",
  surveyorId: "",
  coverage: "",
  reportNo: "",
  plate: "",
  chassis: "",
  vehicleType: "",
  model: "",
  yearFrom: "",
  yearTo: "",
  hasSalvage: "all",
  sortBy: "date_desc",
};

const EXPORT_FILENAME_SLUGS: Record<ExportReportType, string> = {
  reports_register: "awash-reports-register",
  salvage_detail: "awash-salvage-report",
  executive_summary: "awash-executive-summary",
  consolidated: "awash-consolidated-reports",
};

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseFilenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/filename="?([^";]+)"?/i);
  return match?.[1] ?? null;
}

export function ReportsExportClient({
  locale,
  initialData,
  branches,
  surveyors,
  isSurveyor,
}: {
  locale: "en" | "am";
  initialData: ExportResult;
  branches: BranchOption[];
  surveyors: SurveyorOption[];
  isSurveyor: boolean;
}) {
  const isAm = locale === "am";
  const tr = useCallback((am: string, en: string) => (isAm ? am : en), [isAm]);

  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [exportType, setExportType] = useState<ExportReportType>("reports_register");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalFormat, setModalFormat] = useState<"xlsx" | "pdf">("xlsx");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [data, setData] = useState<ExportResult>(initialData);
  const [previewTab, setPreviewTab] = useState<"reports" | "salvage" | "summary">("reports");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState<"xlsx" | "pdf" | null>(null);
  const [asyncStatus, setAsyncStatus] = useState<string | null>(null);

  const reportCatalog = useMemo(
    () => [
      {
        id: "reports_register" as const,
        title: tr("የተጠናቀቁ ሪፖርቶች መዝገብ", "Finalized Reports Register"),
        desc: tr(
          "ዋና የሪፖርት ቁጥሮች፣ ክሌም መለያ፣ ቅርንጫፍ፣ ሽፋን፣ ተሽከርካሪ፣ ሰርቬየር እና የእቃ ብዛት ማጠቃለያ።",
          "Complete register of finalized reports with claim ref, branch, coverage, vehicle, surveyor & part counts.",
        ),
        includes: tr(
          "20 ዓምዶች · የተሽከርካሪ እና ሰርቬየር ዝርዝር · ጠቅላላ ድምር",
          "Includes Report No., Branch, Coverage, Vehicle, Chassis, Surveyor & Replace/Repair/Salvage totals",
        ),
        icon: FileCheck2,
      },
      {
        id: "salvage_detail" as const,
        title: tr("የቅሪት (Salvage) እቃዎች ዝርዝር ሪፖርት", "Salvage Recovery Report"),
        desc: tr(
          "ለኩባንያ የሚመለሱ ቅሪት እቃዎች ከእቃ ስም፣ ብዛት፣ ሪፖርት ቁጥር፣ ሰርቬየር እና ተሽከርካሪ መረጃ ጋር።",
          "Detailed register of company-recovery salvage parts including part names, condition, report no., surveyor & vehicle.",
        ),
        includes: tr(
          "የእቃ ስም (አማ/እን) · ሁኔታ/ምንጭ · ሪፖርት ቁጥር · ሰርቬየር እና ቅርንጫፍ",
          "Includes Bilingual Part Name, Spec/Qty, Report No., Date, Claim Ref, Vehicle & Surveyor details",
        ),
        icon: Recycle,
      },
      {
        id: "executive_summary" as const,
        title: tr("የቅርንጫፍ እና ሰርቬየር ማጠቃለያ ሪፖርት", "Branch & Surveyor Analytics Summary"),
        desc: tr(
          "የቅርንጫፍ እና የሰርቬየሮች አፈጻጸም፣ የመተኪያ/ጥገና/ቅሪት ድምር እና የድርሻ መቶኛ ትንተና።",
          "Management analytics report with key metrics, branch breakdown & surveyor activity totals.",
        ),
        includes: tr(
          "ዋና መለኪያዎች · በቅርንጫፍ ስርጭት · በሰርቬየር አፈጻጸም",
          "Includes Executive KPIs, Branch Breakdown table & Surveyor Activity table with share %",
        ),
        icon: BarChart3,
      },
      {
        id: "consolidated" as const,
        title: tr("ሙሉ የተጠቃለለ ሪፖርት (ሁሉንም ክፍሎች)", "Full Consolidated Report"),
        desc: tr(
          "የተጠናቀቁ ሪፖርቶች መዝገብ፣ የቅሪት እቃዎች ዝርዝር እና የቅርንጫፍ/ሰርቬየር ማጠቃለያ በአንድ ፋይል (ያለ እቃ ዝርዝር)።",
          "Combined package containing Reports Register, Salvage Recovery & Analytics Summary (excludes line-item parts breakdown).",
        ),
        includes: tr(
          "3 የተደራጁ ክፍሎች/ገጾች፡ ሪፖርቶች + ቅሪት + ማጠቃለያ",
          "3 organized sheets/sections: Finalized Reports + Salvage Items + Summary & Analytics",
        ),
        icon: Layers,
      },
    ],
    [tr],
  );

  const handleSelectExportType = (nextType: ExportReportType) => {
    setExportType(nextType);
    if (nextType === "salvage_detail") {
      setPreviewTab("salvage");
    } else if (nextType === "executive_summary") {
      setPreviewTab("summary");
    } else {
      setPreviewTab("reports");
    }
  };

  const openReportCatalogPrompt = (preferredFormat: "xlsx" | "pdf") => {
    setModalFormat(preferredFormat);
    setModalOpen(true);
  };

  const buildQueryParams = useCallback(
    (
      f: FilterState,
      format: "preview" | "xlsx" | "pdf",
      type: ExportReportType,
      ids: Set<string>,
    ) => {
      const qs = new URLSearchParams();
      qs.set("format", format);
      qs.set("locale", locale);
      if (format !== "preview") {
        qs.set("exportType", type);
        if (ids.size > 0) {
          qs.set("reportIds", Array.from(ids).join(","));
        }
      }
      if (f.dateFrom) qs.set("dateFrom", f.dateFrom);
      if (f.dateTo) qs.set("dateTo", f.dateTo);
      if (f.branchId) qs.set("branchId", f.branchId);
      if (f.surveyorId) qs.set("surveyorId", f.surveyorId);
      if (f.coverage) qs.set("coverage", f.coverage);
      if (f.reportNo.trim()) qs.set("reportNo", f.reportNo.trim());
      if (f.plate.trim()) qs.set("plate", f.plate.trim());
      if (f.chassis.trim()) qs.set("chassis", f.chassis.trim());
      if (f.vehicleType.trim()) qs.set("vehicleType", f.vehicleType.trim());
      if (f.model.trim()) qs.set("model", f.model.trim());
      if (f.yearFrom.trim()) qs.set("yearFrom", f.yearFrom.trim());
      if (f.yearTo.trim()) qs.set("yearTo", f.yearTo.trim());
      if (f.hasSalvage !== "all") qs.set("hasSalvage", f.hasSalvage);
      if (f.sortBy !== "date_desc") qs.set("sortBy", f.sortBy);
      return qs.toString();
    },
    [locale],
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.dateFrom) count++;
    if (filters.dateTo) count++;
    if (filters.branchId) count++;
    if (filters.surveyorId) count++;
    if (filters.coverage) count++;
    if (filters.reportNo.trim()) count++;
    if (filters.plate.trim()) count++;
    if (filters.chassis.trim()) count++;
    if (filters.vehicleType.trim()) count++;
    if (filters.model.trim()) count++;
    if (filters.yearFrom.trim()) count++;
    if (filters.yearTo.trim()) count++;
    if (filters.hasSalvage !== "all") count++;
    return count;
  }, [filters]);

  const fetchPreview = useCallback(
    async (nextFilters: FilterState) => {
      setLoadingPreview(true);
      try {
        const res = await fetch(
          `/api/reports/export?${buildQueryParams(nextFilters, "preview", exportType, selectedIds)}`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as ExportResult;
        setData(json);
        const visibleIds = new Set(json.rows.map((r) => r.id));
        setSelectedIds((prev) => {
          if (prev.size === 0) return prev;
          const pruned = new Set<string>();
          for (const id of prev) {
            if (visibleIds.has(id)) pruned.add(id);
          }
          return pruned;
        });
      } catch {
        toast.error(
          tr(
            "የተጠናቀቁ ሪፖርቶችን ማጣራት አልተቻለም",
            "Could not refresh finalized reports preview",
          ),
        );
      } finally {
        setLoadingPreview(false);
      }
    },
    [buildQueryParams, exportType, selectedIds, tr],
  );

  const applyPreset = (preset: "all" | "this_month" | "last_30" | "last_90" | "this_year") => {
    const now = new Date();
    let dateFrom = "";
    let dateTo = "";
    if (preset === "this_month") {
      dateFrom = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      dateTo = isoDate(now);
    } else if (preset === "last_30") {
      const d = new Date(now);
      d.setDate(d.getDate() - 30);
      dateFrom = isoDate(d);
      dateTo = isoDate(now);
    } else if (preset === "last_90") {
      const d = new Date(now);
      d.setDate(d.getDate() - 90);
      dateFrom = isoDate(d);
      dateTo = isoDate(now);
    } else if (preset === "this_year") {
      dateFrom = `${now.getFullYear()}-01-01`;
      dateTo = isoDate(now);
    }
    const next = { ...filters, dateFrom, dateTo };
    setFilters(next);
    void fetchPreview(next);
  };

  const resetAll = () => {
    setFilters(EMPTY_FILTERS);
    setSelectedIds(new Set());
    void fetchPreview(EMPTY_FILTERS);
  };

  const allSelected =
    data.rows.length > 0 && data.rows.every((r) => selectedIds.has(r.id));

  const toggleAllRows = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(data.rows.map((r) => r.id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectedCatalogOption =
    reportCatalog.find((opt) => opt.id === exportType) ?? reportCatalog[0]!;

  const effectiveSummary = useMemo(() => {
    if (selectedIds.size === 0) return data.summary;
    const chosen = data.rows.filter((r) => selectedIds.has(r.id));
    return {
      ...data.summary,
      totalReports: chosen.length,
      totalReplaceItems: chosen.reduce((a, r) => a + r.replaceCount, 0),
      totalRepairItems: chosen.reduce((a, r) => a + r.repairCount, 0),
      totalSalvageItems: chosen.reduce((a, r) => a + r.salvageCount, 0),
    };
  }, [data.rows, data.summary, selectedIds]);

  const salvageMissingInScope =
    exportType === "salvage_detail" && effectiveSummary.totalSalvageItems === 0;

  const maxForModalFormat = getExportMaxForFormat(modalFormat);
  const exceedsFormatCap = effectiveSummary.totalReports > maxForModalFormat;
  const usesAsyncQueue =
    effectiveSummary.totalReports >= EXPORT_LIMITS.ASYNC_THRESHOLD_REPORTS;

  const triggerDownload = async (format: "xlsx" | "pdf") => {
    if (effectiveSummary.totalReports === 0) {
      toast.error(
        tr(
          "ለመላክ ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም",
          "No finalized reports match the current filters",
        ),
      );
      return;
    }
    const maxForFmt = getExportMaxForFormat(format);
    if (effectiveSummary.totalReports > maxForFmt) {
      toast.error(
        tr(
          `የተመረጠው ብዛት (${effectiveSummary.totalReports}) ከከፍተኛው ገደብ (${maxForFmt}) ይበልጣል። እባክዎ ማጣሪያዎቹን ያጥብቡ።`,
          `Selection (${effectiveSummary.totalReports} reports) exceeds the ${format.toUpperCase()} limit of ${maxForFmt}. Narrow your filters first.`,
        ),
      );
      return;
    }
    if (salvageMissingInScope) {
      toast.error(
        tr(
          "በተመረጡት ሪፖርቶች ውስጥ ምንም የቅሪት (Salvage) እቃዎች የሉም",
          "No salvage recovery items exist in the selected reports",
        ),
      );
      return;
    }

    setDownloading(format);
    setAsyncStatus(null);
    try {
      const qs = buildQueryParams(filters, format, exportType, selectedIds);
      const url = `/api/reports/export?${qs}`;

      let res: Response;
      if (effectiveSummary.totalReports >= EXPORT_LIMITS.ASYNC_THRESHOLD_REPORTS) {
        setAsyncStatus(
          tr("በጀርባ በማዘጋጀት ላይ…", "Queued background export job…"),
        );
        const jobRes = await fetch(url, { method: "POST" });
        if (!jobRes.ok) {
          const errJson = (await jobRes.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errJson?.error ?? `Export failed (${jobRes.status})`);
        }
        const jobInit = (await jobRes.json()) as {
          jobId: string;
          status: string;
        };

        // Poll until ready or failed (max ~3 minutes)
        let ready = false;
        for (let attempt = 0; attempt < 220; attempt++) {
          await new Promise((r) => setTimeout(r, 800));
          const pollRes = await fetch(`/api/reports/export/jobs/${jobInit.jobId}`, {
            cache: "no-store",
          });
          if (!pollRes.ok) {
            throw new Error(`Export job polling failed (${pollRes.status})`);
          }
          const pollJson = (await pollRes.json()) as {
            status: "queued" | "running" | "ready" | "failed";
            error?: string | null;
          };
          if (pollJson.status === "ready") {
            ready = true;
            break;
          }
          if (pollJson.status === "failed") {
            throw new Error(pollJson.error || "Background export failed");
          }
          setAsyncStatus(
            pollJson.status === "running"
              ? tr("ፋይሉን በመገንባት ላይ…", "Building large export file…")
              : tr("በተራ ላይ…", "Queued background export…"),
          );
        }
        if (!ready) {
          throw new Error("Export timed out waiting for background job.");
        }
        res = await fetch(`/api/reports/export/jobs/${jobInit.jobId}?download=1`);
      } else {
        res = await fetch(url);
      }

      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errJson?.error ?? `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const today = new Date().toISOString().slice(0, 10);
      const ext = format === "xlsx" ? "xlsx" : "pdf";
      const headerFilename = parseFilenameFromDisposition(
        res.headers.get("content-disposition"),
      );
      const slug = EXPORT_FILENAME_SLUGS[exportType] ?? "awash-finalized-reports";
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = headerFilename ?? `${slug}-${today}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);

      setModalOpen(false);
      toast.success(
        format === "xlsx"
          ? tr(
              `${selectedCatalogOption.title} (Excel) በተሳካ ሁኔታ ወርዷል`,
              `${selectedCatalogOption.title} downloaded as Excel`,
            )
          : tr(
              `${selectedCatalogOption.title} (PDF) በተሳካ ሁኔታ ወርዷል`,
              `${selectedCatalogOption.title} downloaded as PDF`,
            ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : tr(
              "ፋይሉን ማውረድ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
              "Export download failed. Please try again.",
            ),
      );
    } finally {
      setAsyncStatus(null);
      setDownloading(null);
    }
  };

  const onEnterApply = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void fetchPreview(filters);
    }
  };

  const presetMatches = (preset: "all" | "this_month" | "last_30" | "last_90" | "this_year") => {
    const now = new Date();
    const today = isoDate(now);
    if (preset === "all") return !filters.dateFrom && !filters.dateTo;
    if (preset === "this_month") {
      const m1 = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      return filters.dateFrom === m1 && filters.dateTo === today;
    }
    if (preset === "last_30") {
      const d = new Date(now);
      d.setDate(d.getDate() - 30);
      return filters.dateFrom === isoDate(d) && filters.dateTo === today;
    }
    if (preset === "last_90") {
      const d = new Date(now);
      d.setDate(d.getDate() - 90);
      return filters.dateFrom === isoDate(d) && filters.dateTo === today;
    }
    return filters.dateFrom === `${now.getFullYear()}-01-01` && filters.dateTo === today;
  };

  const SelectedCatalogIcon = selectedCatalogOption.icon;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {tr("የተጠናቀቁ ሪፖርቶች መላኪያ", "Export Finalized Reports")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              "የተጠናቀቁ ብቻ · በማንኛውም መመዘኛ ያጣሩ ወይም ሪፖርቶችን በተናጠል ይምረጡ፣ ከዚያም ከሪፖርት ካታሎግ መርጠው በExcel ወይም PDF ያውርዱ።",
              "Filter across any criteria or select specific finalized reports below, then generate your chosen report from the catalog in Excel or PDF.",
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] px-3 text-xs font-medium text-[color:var(--acc-ink)] hover:opacity-90 whitespace-nowrap"
            >
              <span className="font-mono tabular-nums">
                {selectedIds.size} {tr("ተመርጠዋል", "selected")}
              </span>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <Button
            variant="primary"
            onClick={() => openReportCatalogPrompt(modalFormat)}
            disabled={loadingPreview || effectiveSummary.totalReports === 0}
            icon={<Download className="h-4 w-4" />}
          >
            {selectedIds.size > 0
              ? tr(
                  `ሪፖርት አውጣ (${selectedIds.size})`,
                  `Generate Report (${selectedIds.size})`,
                )
              : tr("ሪፖርት አውጣ", "Generate Report")}
          </Button>
        </div>
      </header>

      {data.truncated && (
        <div
          role="status"
          className="rounded-lg border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] px-4 py-3 text-sm text-[color:var(--warn)]"
        >
          {tr(
            "ከ5,000 በላይ የተጠናቀቁ ሪፖርቶች አሉ። ዝርዝሩ የመጀመሪያዎቹን 5,000 ብቻ ያሳያል፤ ለማውረድ ፍለጋውን ያጥቡ።",
            "More than 5,000 finalized reports match. Only the first 5,000 are shown; narrow the filters before exporting.",
          )}
        </div>
      )}

      {/* On-Page Report Type Chooser Bar */}
      <section
        aria-label={tr("የሚላከውን የሪፖርት ዓይነት ይምረጡ", "Select Report Type to Export")}
        className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-4 shadow-[var(--shadow-xs)]"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="space-y-0.5">
              <label
                htmlFor="onpage-export-type"
                className="block text-xs font-semibold text-[color:var(--ink)]"
              >
                {tr("የሚላከውን የሪፖርት ዓይነት ይምረጡ", "Choose Report to Export")}
              </label>
              <p className="text-xs text-[color:var(--mut)]">
                {selectedCatalogOption.includes}
              </p>
              {salvageMissingInScope && (
                <p className="text-xs font-medium text-[color:var(--warn)]">
                  {tr(
                    "በተመረጡት ሪፖርቶች ውስጥ የቅሪት (Salvage) እቃ የለም።",
                    "No salvage recovery items exist in the currently matched or selected reports.",
                  )}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label={tr("የሪፖርት ዓይነቶች", "Report types")}
              className="inline-flex flex-wrap rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-1 gap-1"
            >
              {reportCatalog.map((item) => {
                const Icon = item.icon;
                const active = exportType === item.id;
                const shortLabel =
                  item.id === "reports_register"
                    ? tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports")
                    : item.id === "salvage_detail"
                      ? tr("ቅሪት (Salvage)", "Salvage Items")
                      : item.id === "executive_summary"
                        ? tr("ማጠቃለያ", "Summary")
                        : tr("ሙሉ የተጠቃለለ", "Consolidated");
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectExportType(item.id)}
                    className={
                      "inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors " +
                      (active
                        ? "bg-[color:var(--card)] text-[color:var(--acc-ink)] shadow-[var(--shadow-xs)]"
                        : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="w-full sm:w-64">
              <Select
                id="onpage-export-type"
                aria-label={tr("የሪፖርት ካታሎግ ዓይነት", "Report catalog type")}
                value={exportType}
                onChange={(e) =>
                  handleSelectExportType(e.target.value as ExportReportType)
                }
              >
                {reportCatalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>
      </section>

      {/* Report Catalog Selection Modal Prompt */}
      <Modal
        open={modalOpen}
        onClose={() => !downloading && setModalOpen(false)}
        title={tr("ከሪፖርት ካታሎግ ይምረጡ እና ያውርዱ", "Generate Report from Catalog")}
        width="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={Boolean(downloading)}
            >
              {tr("ሰርዝ", "Cancel")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => triggerDownload(modalFormat)}
              loading={Boolean(downloading)}
              disabled={
                effectiveSummary.totalReports === 0 ||
                salvageMissingInScope ||
                exceedsFormatCap
              }
              icon={
                modalFormat === "xlsx" ? (
                  <FileSpreadsheet className="h-4 w-4" />
                ) : (
                  <FileText className="h-4 w-4" />
                )
              }
            >
              {modalFormat === "xlsx"
                ? tr("Excel (.xlsx) አውርድ", "Generate & Download Excel")
                : tr("PDF (.pdf) አውርድ", "Generate & Download PDF")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Catalog Dropdown */}
          <div>
            <label
              htmlFor="export-catalog-select"
              className="mb-1.5 block text-xs font-semibold text-[color:var(--ink)]"
            >
              {tr("የሪፖርት ካታሎግ ዓይነት", "Report Catalog Type")}
            </label>
            <Select
              id="export-catalog-select"
              value={exportType}
              onChange={(e) =>
                handleSelectExportType(e.target.value as ExportReportType)
              }
            >
              {reportCatalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </Select>
          </div>

          {/* Selected Catalog Report Details Card */}
          <div className="rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-3.5">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]">
                <SelectedCatalogIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-sm font-semibold text-[color:var(--ink)]">
                  {selectedCatalogOption.title}
                </div>
                <p className="text-xs leading-relaxed text-[color:var(--ink-2)]">
                  {selectedCatalogOption.desc}
                </p>
                <p className="pt-1 text-[11px] font-medium text-[color:var(--mut)]">
                  {selectedCatalogOption.includes}
                </p>
              </div>
            </div>
          </div>

          {salvageMissingInScope && (
            <div className="flex items-start gap-2 rounded-[var(--r)] border border-[color:var(--warn)]/40 bg-[color:var(--warn-2)] px-3 py-2.5 text-xs text-[color:var(--warn)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {tr(
                  "በተመረጡት ሪፖርቶች ውስጥ ምንም የቅሪት (Salvage) እቃዎች የሉም። ሌላ ሪፖርት ይምረጡ ወይም ማጣሪያውን ያስተካክሉ።",
                  "No salvage recovery items exist in the currently matched or selected reports. Choose another report type or broaden your filters.",
                )}
              </span>
            </div>
          )}

          {/* Output Format Toggle */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[color:var(--ink)]">
              {tr("የፋይል ቅርጸት", "Export Format")}
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setModalFormat("xlsx")}
                className={
                  "flex items-center justify-center gap-2 rounded-[var(--r)] border px-3 py-2.5 text-xs font-semibold transition-colors " +
                  (modalFormat === "xlsx"
                    ? "border-[color:var(--acc-ink)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                    : "border-[color:var(--line)] bg-[color:var(--card)] text-[color:var(--ink-2)] hover:text-[color:var(--ink)]")
                }
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => setModalFormat("pdf")}
                className={
                  "flex items-center justify-center gap-2 rounded-[var(--r)] border px-3 py-2.5 text-xs font-semibold transition-colors " +
                  (modalFormat === "pdf"
                    ? "border-[color:var(--acc-ink)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                    : "border-[color:var(--line)] bg-[color:var(--card)] text-[color:var(--ink-2)] hover:text-[color:var(--ink)]")
                }
              >
                <FileText className="h-4 w-4" />
                <span>PDF Document (.pdf)</span>
              </button>
            </div>
          </div>

          {exceedsFormatCap && (
            <div className="flex items-start gap-2 rounded-[var(--r)] border border-[color:var(--rep-line)] bg-[color:var(--rep-2)] px-3 py-2.5 text-xs text-[color:var(--rep)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {tr(
                  `የተመረጡት ${effectiveSummary.totalReports} ሪፖርቶች ከ${modalFormat.toUpperCase()} ከፍተኛ ገደብ (${maxForModalFormat}) ይበልጣሉ። እባክዎ የቀን ወይም የቅርንጫፍ ማጣሪያዎችን ያጥብቡ።`,
                  `Matched scope (${effectiveSummary.totalReports} reports) exceeds the ${modalFormat.toUpperCase()} export limit (${maxForModalFormat}). Narrow your date or branch filters, or choose Excel.`,
                )}
              </span>
            </div>
          )}

          {usesAsyncQueue && !exceedsFormatCap && (
            <div className="flex items-center gap-2 rounded-[var(--r)] border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] px-3 py-2 text-xs text-[color:var(--acc-ink)]">
              <Loader2
                className={`h-3.5 w-3.5 shrink-0 ${downloading ? "animate-spin" : ""}`}
              />
              <span>
                {asyncStatus ??
                  tr(
                    `ትልቅ ስብስብ (${effectiveSummary.totalReports} ሪፖርቶች) — በጀርባ ተግባር በደህንነት ይዘጋጃል።`,
                    `Large batch (${effectiveSummary.totalReports} reports) — will process via async background queue.`,
                  )}
              </span>
            </div>
          )}

          {/* Scope Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--bg)]/60 px-3.5 py-2 text-xs">
            <span className="text-[color:var(--mut)]">
              {tr("የተካተተ መጠን:", "Export Scope:")}
            </span>
            <span className="font-mono font-semibold tabular-nums text-[color:var(--ink)]">
              {selectedIds.size > 0
                ? tr(
                    `${selectedIds.size} የተመረጡ (ከ${data.rows.length})`,
                    `${selectedIds.size} selected (of ${data.rows.length})`,
                  )
                : tr(
                    `ሁሉም ${data.rows.length} የተጠናቀቁ ሪፖርቶች`,
                    `All ${data.rows.length} matched reports`,
                  )}
              {activeFilterCount > 0 &&
                ` · ${activeFilterCount} ${tr("ማጣሪያ", "filters")}`}
            </span>
          </div>
        </div>
      </Modal>

      {/* Hairline 4-Column KPI Summary Strip (Reflects Selection or Filter Scope) */}
      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="grid grid-cols-2 sm:grid-cols-4 sm:divide-x sm:divide-[color:var(--line)]">
          <div className="px-5 py-4">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--success)]">
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>
                {selectedIds.size > 0
                  ? tr("የተመረጡ ሪፖርቶች", "Selected Reports")
                  : tr("የተገኙ ሪፖርቶች", "Matching Reports")}
              </span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {effectiveSummary.totalReports.toLocaleString()}
            </div>
          </div>

          <div className="border-l border-[color:var(--line)] px-5 py-4 sm:border-l-0">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--rep)]">
              <Package className="h-3.5 w-3.5" />
              <span>{tr("የሚለወጡ እቃዎች", "Replace Parts")}</span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {effectiveSummary.totalReplaceItems.toLocaleString()}
            </div>
          </div>

          <div className="border-t border-[color:var(--line)] px-5 py-4 sm:border-t-0">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--fix-ink)]">
              <Wrench className="h-3.5 w-3.5" />
              <span>{tr("የሚጠገኑ እቃዎች", "Repair Parts")}</span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {effectiveSummary.totalRepairItems.toLocaleString()}
            </div>
          </div>

          <div className="border-l border-t border-[color:var(--line)] px-5 py-4 sm:border-l-0 sm:border-t-0">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--warn)]">
              <Recycle className="h-3.5 w-3.5" />
              <span>{tr("ሪከቨሪ (ቅሪት)", "Salvage Items")}</span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {effectiveSummary.totalSalvageItems.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Comprehensive Filter Mechanism */}
      <section
        aria-label={tr("የማጣሪያ መቆጣጠሪያ", "Export filters")}
        className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] p-5 shadow-[var(--shadow-xs)]"
      >
        {/* Top row: Quick Date Presets + Advanced toggle */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--mut)]">
              <Calendar className="h-3.5 w-3.5" />
              <span>{tr("ፈጣን ጊዜ:", "Quick range:")}</span>
            </span>
            {(
              [
                ["all", tr("ሁሉም ጊዜ", "All Time")],
                ["this_month", tr("በዚህ ወር", "This Month")],
                ["last_30", tr("ያለፉት 30 ቀናት", "Last 30 Days")],
                ["last_90", tr("ያለፉት 90 ቀናት", "Last 90 Days")],
                ["this_year", tr("በዚህ ዓመት", "This Year")],
              ] as const
            ).map(([key, label]) => {
              const active = presetMatches(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={
                    "rounded-[var(--r-sm)] border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors " +
                    (active
                      ? "border-[color:var(--acc-ink)] bg-[color:var(--acc-2)] text-[color:var(--acc-ink)]"
                      : "border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--ink-2)] hover:text-[color:var(--ink)]")
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((s) => !s)}
            aria-expanded={showAdvanced}
            className="inline-flex items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[color:var(--ink-2)] hover:text-[color:var(--ink)] whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {showAdvanced
                ? tr("ተጨማሪ ማጣሪያዎችን ደብቅ", "Hide vehicle & item filters")
                : tr("ተጨማሪ ማጣሪያዎች", "More filters (plate, chassis, model, year)")}
            </span>
            {showAdvanced ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Primary Filters Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
              {tr("ከቀን", "From date")}
            </label>
            <Input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
              {tr("እስከ ቀን", "To date")}
            </label>
            <Input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
              {tr("ቅርንጫፍ", "Branch")}
            </label>
            <Select
              value={filters.branchId}
              onChange={(e) => setFilters({ ...filters, branchId: e.target.value })}
            >
              <option value="">{tr("ሁሉም ቅርንጫፎች", "All branches")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {(isAm ? b.names.am || b.names.en : b.names.en || b.names.am) ?? b.code}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
              {tr("የሽፋን ዓይነት", "Coverage")}
            </label>
            <Select
              value={filters.coverage}
              onChange={(e) => setFilters({ ...filters, coverage: e.target.value })}
            >
              <option value="">{tr("ሁሉም ሽፋኖች", "All coverages")}</option>
              <option value="comprehensive">{tr("ሙሉ ኢንሹራንስ", "Comprehensive")}</option>
              <option value="third_party">{tr("ሦስተኛ ወገን", "Third party")}</option>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
              {tr("ሰርቬየር", "Surveyor")}
            </label>
            <Select
              value={filters.surveyorId}
              disabled={isSurveyor}
              onChange={(e) => setFilters({ ...filters, surveyorId: e.target.value })}
            >
              <option value="">
                {isSurveyor
                  ? tr("የራሴ ሪፖርቶች ብቻ", "My reports only")
                  : tr("ሁሉም ሰርቬየሮች", "All surveyors")}
              </option>
              {!isSurveyor &&
                surveyors.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
            </Select>
          </div>
        </div>

        {/* Advanced Collapsible Filters */}
        {showAdvanced && (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[color:var(--line)] pt-4 sm:grid-cols-2 lg:grid-cols-4 anim-fade">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                {tr("የሪፖርት ቁጥር", "Report no.")}
              </label>
              <Input
                value={filters.reportNo}
                onChange={(e) => setFilters({ ...filters, reportNo: e.target.value })}
                onKeyDown={onEnterApply}
                placeholder={tr("ለምሳሌ ADD-2026-", "e.g. ADD-2026-")}
                className="font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                {tr("የሰሌዳ ቁጥር", "Plate no.")}
              </label>
              <Input
                value={filters.plate}
                onChange={(e) => setFilters({ ...filters, plate: e.target.value })}
                onKeyDown={onEnterApply}
                placeholder="AA-2-B12345"
                className="font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                {tr("የሻሲ ቁጥር", "Chassis no.")}
              </label>
              <Input
                value={filters.chassis}
                onChange={(e) => setFilters({ ...filters, chassis: e.target.value })}
                onKeyDown={onEnterApply}
                placeholder={tr("የሻሲ ቁጥር ይፈልጉ", "Chassis substring")}
                className="font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                {tr("የተሽከርካሪ ዓይነት", "Vehicle type")}
              </label>
              <Input
                value={filters.vehicleType}
                onChange={(e) => setFilters({ ...filters, vehicleType: e.target.value })}
                onKeyDown={onEnterApply}
                placeholder={tr("ለምሳሌ Pickup / Sedan", "e.g. Pickup, Sedan")}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                {tr("ሞዴል", "Model")}
              </label>
              <Input
                value={filters.model}
                onChange={(e) => setFilters({ ...filters, model: e.target.value })}
                onKeyDown={onEnterApply}
                placeholder={tr("ለምሳሌ Hilux / Corolla", "e.g. Hilux, Corolla")}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                  {tr("ከዓ.ም", "Year from")}
                </label>
                <Input
                  type="number"
                  min={1950}
                  max={2100}
                  value={filters.yearFrom}
                  onChange={(e) => setFilters({ ...filters, yearFrom: e.target.value })}
                  onKeyDown={onEnterApply}
                  placeholder="2015"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                  {tr("እስከ ዓ.ም", "Year to")}
                </label>
                <Input
                  type="number"
                  min={1950}
                  max={2100}
                  value={filters.yearTo}
                  onChange={(e) => setFilters({ ...filters, yearTo: e.target.value })}
                  onKeyDown={onEnterApply}
                  placeholder="2026"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                {tr("የሪከቨሪ ሁኔታ", "Salvage filter")}
              </label>
              <Select
                value={filters.hasSalvage}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    hasSalvage: e.target.value as FilterState["hasSalvage"],
                  })
                }
              >
                <option value="all">{tr("ሁሉም ሪፖርቶች", "All reports")}</option>
                <option value="yes">{tr("ሪከቨሪ ያላቸው ብቻ", "With salvage parts only")}</option>
                <option value="no">{tr("ሪከቨሪ የሌላቸው ብቻ", "Without salvage parts")}</option>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[color:var(--mut)]">
                {tr("ቅደም ተከተል", "Sort order")}
              </label>
              <Select
                value={filters.sortBy}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    sortBy: e.target.value as FilterState["sortBy"],
                  })
                }
              >
                <option value="date_desc">{tr("ቀን (አዲስ መጀመሪያ)", "Date (Newest first)")}</option>
                <option value="date_asc">{tr("ቀን (አሮጌ መጀመሪያ)", "Date (Oldest first)")}</option>
                <option value="report_no_asc">{tr("የሪፖርት ቁጥር (ሀ-ፐ / A-Z)", "Report No. (Ascending)")}</option>
                <option value="report_no_desc">{tr("የሪፖርት ቁጥር (ፐ-ሀ / Z-A)", "Report No. (Descending)")}</option>
              </Select>
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line)] pt-3.5">
          <p className="text-xs text-[color:var(--mut)]">
            {tr(
              "ጠቃሚ ምክር፡ ከታች ባለው ሰንጠረዥ ውስጥ የሚፈልጉትን ሪፖርቶች ብቻ በመምረጥ (Checkbox) በተናጠል ማውረድ ይችላሉ።",
              "Tip: Check specific rows below to export only those reports, or leave unchecked to export all matching reports.",
            )}
          </p>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={activeFilterCount === 0 && selectedIds.size === 0 && !loadingPreview}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              {tr("አጽዳ", "Reset")}
              {activeFilterCount > 0 && ` (${activeFilterCount})`}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => fetchPreview(filters)}
              loading={loadingPreview}
              icon={<Filter className="h-3.5 w-3.5" />}
            >
              {tr("ውጤት አሳይ", "Apply filters")}
            </Button>
          </div>
        </div>
      </section>

      {/* Live Preview: Finalized Reports, Salvage Items Detail, and Summary */}
      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] px-5 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--surface-subtle)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPreviewTab("reports")}
                className={
                  "rounded-[6px] px-3 py-1.5 font-medium whitespace-nowrap transition-colors " +
                  (previewTab === "reports"
                    ? "bg-[color:var(--card)] text-[color:var(--ink)] shadow-[var(--shadow-xs)]"
                    : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                }
              >
                {tr("የተጠናቀቁ ሪፖርቶች", "Finalized Reports")} ({data.rows.length})
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab("salvage")}
                className={
                  "inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 font-medium whitespace-nowrap transition-colors " +
                  (previewTab === "salvage"
                    ? "bg-[color:var(--card)] text-[color:var(--warn)] shadow-[var(--shadow-xs)]"
                    : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                }
              >
                <Recycle className="h-3.5 w-3.5" />
                <span>
                  {tr("የቅሪት (Salvage) ዝርዝር", "Salvage Detail")} ({data.salvageItems.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab("summary")}
                className={
                  "inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 font-medium whitespace-nowrap transition-colors " +
                  (previewTab === "summary"
                    ? "bg-[color:var(--card)] text-[color:var(--acc-ink)] shadow-[var(--shadow-xs)]"
                    : "text-[color:var(--mut)] hover:text-[color:var(--ink)]")
                }
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>{tr("ማጠቃለያ", "Summary")}</span>
              </button>
            </div>
            {loadingPreview && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[color:var(--acc-ink)]" />
            )}
          </div>

          <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
            {selectedIds.size > 0
              ? tr(
                  `ወሰን: ${selectedIds.size} የተመረጡ ሪፖርቶች`,
                  `Scope: ${selectedIds.size} selected of ${data.rows.length}`,
                )
              : tr(
                  `ወሰን: ሁሉም ${data.rows.length} የተገኙ ሪፖርቶች`,
                  `Scope: All ${data.rows.length} matched reports`,
                )}
          </span>
        </div>

        {previewTab === "reports" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                <tr>
                  <th className="w-10 px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      aria-label={tr("ሁሉንም ምረጥ", "Select all reports")}
                      checked={allSelected}
                      onChange={toggleAllRows}
                      disabled={data.rows.length === 0}
                      className="h-4 w-4 cursor-pointer rounded border-[color:var(--line-2)]"
                    />
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("የሪፖርት ቁጥር", "Report no.")}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("ቀን", "Date")}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("ቅርንጫፍ", "Branch")}</th>
                  <th className="hidden px-4 py-3 whitespace-nowrap md:table-cell">{tr("ሽፋን", "Coverage")}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("ሰሌዳ", "Plate")}</th>
                  <th className="hidden px-4 py-3 whitespace-nowrap lg:table-cell">{tr("ተሽከርካሪ / ሞዴል", "Vehicle")}</th>
                  <th className="hidden px-4 py-3 whitespace-nowrap xl:table-cell">{tr("ሻሲ", "Chassis")}</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">{tr("መተኪያ / ጥገና / ቅሪት", "Rpl / Rpr / Slv")}</th>
                  {!isSurveyor && (
                    <th className="hidden px-4 py-3 whitespace-nowrap xl:table-cell">{tr("ሰርቬየር", "Surveyor")}</th>
                  )}
                  <th className="w-24 px-4 py-3 text-right whitespace-nowrap">{tr("እርምጃ", "Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--line)]">
                {data.rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={isSurveyor ? 10 : 11}
                      className="px-4 py-16 text-center"
                    >
                      <div className="mx-auto flex max-w-sm flex-col items-center space-y-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
                          <Download className="h-5 w-5" />
                        </div>
                        <p className="text-sm font-medium text-[color:var(--ink)]">
                          {tr("ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም", "No finalized reports match")}
                        </p>
                        <p className="text-xs text-[color:var(--mut)]">
                          {tr(
                            "በተመረጡት ማጣሪያዎች የተጠናቀቀ ሪፖርት የለም። ማጣሪያዎቹን አጽድተው ይሞክሩ።",
                            "Only finalized reports appear here. Adjust or reset your filters to broaden the export set.",
                          )}
                        </p>
                        {activeFilterCount > 0 && (
                          <Button variant="secondary" size="sm" onClick={resetAll}>
                            {tr("ማጣሪያዎችን አጽዳ", "Reset filters")}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}

                {data.rows.map((r) => {
                  const isChecked = selectedIds.has(r.id);
                  return (
                    <tr
                      key={r.id}
                      className={
                        "transition-colors hover:bg-[color:var(--bg)]/60 " +
                        (isChecked ? "bg-[color:var(--acc-2)]/40" : "")
                      }
                    >
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.reportNo}`}
                          checked={isChecked}
                          onChange={() => toggleRow(r.id)}
                          className="h-4 w-4 cursor-pointer rounded border-[color:var(--line-2)]"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link
                          href={`/${locale}/reports/${r.id}`}
                          className="font-mono text-xs font-semibold text-[color:var(--acc-ink)] hover:underline"
                        >
                          {r.reportNo}
                        </Link>
                        {r.claimRef && (
                          <div className="font-mono text-[11px] text-[color:var(--mut)]">
                            {r.claimRef}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[color:var(--ink-2)] whitespace-nowrap">
                        {r.reportDate}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[color:var(--ink)] whitespace-nowrap">
                        {r.branchCode}
                      </td>
                      <td className="hidden px-4 py-3 text-xs whitespace-nowrap md:table-cell">
                        {r.coverage === "comprehensive" ? (
                          <span className="font-medium text-[color:var(--acc-ink)]">
                            {tr("ሙሉ", "Comprehensive")}
                          </span>
                        ) : r.coverage === "third_party" ? (
                          <span className="text-[color:var(--ink-2)]">
                            {tr("ሦስተኛ ወገን", "Third party")}
                          </span>
                        ) : (
                          <span className="text-[color:var(--mut)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[color:var(--ink)] whitespace-nowrap">
                        {r.plateNo || "—"}
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-[color:var(--ink-2)] whitespace-nowrap lg:table-cell">
                        {[r.vehicleType, r.model, r.manufactureYear]
                          .filter(Boolean)
                          .join(" ") || "—"}
                      </td>
                      <td className="hidden px-4 py-3 font-mono text-xs text-[color:var(--mut)] whitespace-nowrap xl:table-cell">
                        {r.chassisNo || "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="font-semibold text-[color:var(--rep)]">
                          {r.replaceCount}
                        </span>
                        <span className="mx-1 text-[color:var(--line-2)]">/</span>
                        <span className="font-semibold text-[color:var(--fix-ink)]">
                          {r.repairCount}
                        </span>
                        <span className="mx-1 text-[color:var(--line-2)]">/</span>
                        <span
                          className={
                            r.salvageCount > 0
                              ? "font-semibold text-[color:var(--warn)]"
                              : "text-[color:var(--mut)]"
                          }
                        >
                          {r.salvageCount}
                        </span>
                      </td>
                      {!isSurveyor && (
                        <td className="hidden px-4 py-3 text-xs text-[color:var(--ink-2)] whitespace-nowrap xl:table-cell">
                          {r.surveyorName || "—"}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            href={`/${locale}/reports/${r.id}/preview`}
                            title={tr("A4 ቅድመ እይታ", "A4 Preview")}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[color:var(--line)] bg-[color:var(--card)] px-2 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)]"
                          >
                            <Printer className="h-3 w-3" />
                          </Link>
                          <Link
                            href={`/${locale}/reports/${r.id}`}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] px-2 text-xs font-medium text-[color:var(--acc-ink)] hover:opacity-90"
                          >
                            <span>{tr("ክፈት", "Open")}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : previewTab === "salvage" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">#</th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("የእቃ ስም (አማ / እን)", "Part Name")}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("ዝርዝር እና ብዛት", "Spec & Qty")}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("የሪፖርት ቁጥር / ቀን", "Report No. & Date")}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{tr("ሰርቬየር እና ቅርንጫፍ", "Surveyor & Branch")}</th>
                  <th className="hidden px-4 py-3 whitespace-nowrap lg:table-cell">{tr("ተሽከርካሪ እና ሻሲ", "Vehicle & Chassis")}</th>
                  <th className="hidden px-4 py-3 whitespace-nowrap xl:table-cell">{tr("መግለጫ", "Remark")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--line)]">
                {data.salvageItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-14 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center space-y-2">
                        <Recycle className="h-7 w-7 text-[color:var(--mut)]" />
                        <p className="text-sm font-medium text-[color:var(--ink)]">
                          {tr("ምንም የቅሪት (Salvage) እቃዎች አልተገኙም", "No salvage items recorded")}
                        </p>
                        <p className="text-xs text-[color:var(--mut)]">
                          {tr(
                            "በተመረጡት የተጠናቀቁ ሪፖርቶች ውስጥ ለኩባንያ የሚመለስ ቅሪት እቃ የለም።",
                            "No replacement parts flagged as salvage recovery exist within the matched reports.",
                          )}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  data.salvageItems.map((s, idx) => (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-[color:var(--bg)]/60"
                    >
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[color:var(--mut)] whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-[color:var(--ink)]">
                          {isAm ? s.partNameAm || s.partNameEn : s.partNameEn || s.partNameAm}
                        </div>
                        {s.partNameAm && s.partNameEn && (
                          <div className="text-[11px] text-[color:var(--mut)]">
                            {isAm ? s.partNameEn : s.partNameAm}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <div className="font-mono font-medium text-[color:var(--warn)]">
                          #{s.position} ·{" "}
                          {s.condition === "new"
                            ? tr("አዲስ", "New")
                            : s.condition === "used"
                              ? tr("ያገለገለ", "Used")
                              : "—"}
                          {s.origin
                            ? ` / ${
                                s.origin === "genuine"
                                  ? tr("ኦሪጅናል", "Genuine")
                                  : tr("ሎካል", "Local")
                              }`
                            : ""}
                        </div>
                        <div className="font-mono text-[11px] text-[color:var(--mut)]">
                          {tr("ብዛት", "Qty")}: {s.quantity}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link
                          href={`/${locale}/reports/${s.reportId}`}
                          className="font-mono text-xs font-semibold text-[color:var(--acc-ink)] hover:underline"
                        >
                          {s.reportNo}
                        </Link>
                        <div className="font-mono text-[11px] text-[color:var(--mut)]">
                          {s.reportDate}
                          {s.claimRef ? ` · ${s.claimRef}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-xs font-medium text-[color:var(--ink)]">
                          {s.surveyorName || "—"}
                        </div>
                        <div className="font-mono text-[11px] text-[color:var(--mut)]">
                          {s.branchCode}
                          {s.surveyorPhone ? ` · ${s.surveyorPhone}` : ""}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 text-xs lg:table-cell">
                        <div className="font-mono font-medium text-[color:var(--ink)]">
                          {s.plateNo || "—"}{" "}
                          <span className="font-sans font-normal text-[color:var(--ink-2)]">
                            {[s.vehicleType, s.model, s.manufactureYear]
                              .filter(Boolean)
                              .join(" ")}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[color:var(--mut)]">
                          {s.chassisNo || "—"}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-[color:var(--mut)] xl:table-cell">
                        {s.remark || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-2">
            <div className="overflow-hidden rounded-[var(--r)] border border-[color:var(--line)]">
              <div className="border-b border-[color:var(--line)] bg-[color:var(--bg)] px-4 py-2.5 text-xs font-semibold text-[color:var(--ink)]">
                {tr("በቅርንጫፍ የተጠቃለሉ", "Breakdown by Branch")} ({data.summary.branchBreakdown.length})
              </div>
              <table className="w-full text-xs">
                <thead className="border-b border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-left text-[11px] uppercase tracking-wider text-[color:var(--mut)]">
                  <tr>
                    <th className="px-3 py-2">{tr("ቅርንጫፍ", "Branch")}</th>
                    <th className="px-3 py-2 text-right">{tr("ሪፖርት", "Reports")}</th>
                    <th className="px-3 py-2 text-right">{tr("መተኪያ", "Rpl")}</th>
                    <th className="px-3 py-2 text-right">{tr("ጥገና", "Rpr")}</th>
                    <th className="px-3 py-2 text-right">{tr("ቅሪት", "Slv")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--line)]">
                  {data.summary.branchBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-[color:var(--mut)]">
                        {tr("ምንም መረጃ የለም", "No branch statistics available")}
                      </td>
                    </tr>
                  ) : (
                    data.summary.branchBreakdown.map((b) => (
                      <tr key={b.key}>
                        <td className="px-3 py-2 font-medium text-[color:var(--ink)]">
                          <span className="font-mono text-[color:var(--acc-ink)]">{b.key}</span>{" "}
                          <span className="text-[color:var(--mut)]">
                            {isAm ? b.labelAm || b.labelEn : b.labelEn || b.labelAm}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                          {b.reports}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[color:var(--rep)]">
                          {b.replaceItems}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[color:var(--fix-ink)]">
                          {b.repairItems}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[color:var(--warn)]">
                          {b.salvageItems}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="overflow-hidden rounded-[var(--r)] border border-[color:var(--line)]">
              <div className="border-b border-[color:var(--line)] bg-[color:var(--bg)] px-4 py-2.5 text-xs font-semibold text-[color:var(--ink)]">
                {tr("በሰርቬየር የተጠቃለሉ", "Breakdown by Surveyor")} ({data.summary.surveyorBreakdown.length})
              </div>
              <table className="w-full text-xs">
                <thead className="border-b border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-left text-[11px] uppercase tracking-wider text-[color:var(--mut)]">
                  <tr>
                    <th className="px-3 py-2">{tr("ሰርቬየር", "Surveyor")}</th>
                    <th className="px-3 py-2 text-right">{tr("ሪፖርት", "Reports")}</th>
                    <th className="px-3 py-2 text-right">{tr("እቃዎች", "Parts")}</th>
                    <th className="px-3 py-2 text-right">{tr("ቅሪት", "Salvage")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--line)]">
                  {data.summary.surveyorBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-[color:var(--mut)]">
                        {tr("ምንም መረጃ የለም", "No surveyor statistics available")}
                      </td>
                    </tr>
                  ) : (
                    data.summary.surveyorBreakdown.map((s) => (
                      <tr key={s.key}>
                        <td className="px-3 py-2 font-medium text-[color:var(--ink)]">
                          {isAm ? s.labelAm || s.labelEn : s.labelEn || s.labelAm}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                          {s.reports}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[color:var(--ink-2)]">
                          {s.replaceItems + s.repairItems}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[color:var(--warn)]">
                          {s.salvageItems}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
