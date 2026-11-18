"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Package,
  Printer,
  Recycle,
  RotateCcw,
  SlidersHorizontal,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { toast } from "@/components/ui/Toast";
import type { ExportResult } from "@/server/queries/reports";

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
  includeItems: boolean;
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
  includeItems: true,
};

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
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
  const tr = (am: string, en: string) => (isAm ? am : en);

  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [data, setData] = useState<ExportResult>(initialData);
  const [previewTab, setPreviewTab] = useState<"reports" | "salvage">("reports");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [downloading, setDownloading] = useState<"xlsx" | "pdf" | null>(null);

  const buildQueryParams = useCallback(
    (f: FilterState, format: "preview" | "xlsx" | "pdf") => {
      const qs = new URLSearchParams();
      qs.set("format", format);
      qs.set("locale", locale);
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
      if (f.includeItems) qs.set("includeItems", "1");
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
          `/api/reports/export?${buildQueryParams(nextFilters, "preview")}`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as ExportResult;
        setData(json);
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
    [buildQueryParams, isAm],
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
    void fetchPreview(EMPTY_FILTERS);
  };

  const triggerDownload = async (format: "xlsx" | "pdf") => {
    if (data.summary.totalReports === 0) {
      toast.error(
        tr(
          "ለመላክ ምንም የተጠናቀቁ ሪፖርቶች አልተገኙም",
          "No finalized reports match the current filters",
        ),
      );
      return;
    }
    setDownloading(format);
    try {
      const url = `/api/reports/export?${buildQueryParams(filters, format)}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const today = new Date().toISOString().slice(0, 10);
      const ext = format === "xlsx" ? "xlsx" : "pdf";
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `awash-finalized-reports-${today}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);

      toast.success(
        format === "xlsx"
          ? tr("Excel ፋይል በተሳካ ሁኔታ ወርዷል", "Excel workbook downloaded")
          : tr("PDF ፋይል በተሳካ ሁኔታ ወርዷል", "PDF report downloaded"),
      );
    } catch {
      toast.error(
        tr(
          "ፋይሉን ማውረድ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
          "Export download failed. Please try again.",
        ),
      );
    } finally {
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
              "የተጠናቀቁ ብቻ · በቀን፣ ቅርንጫፍ፣ ተሽከርካሪ እና ሰርቬየር አጣርተው የቅሪት ዝርዝር ጭምር በExcel ወይም PDF ያውርዱ።",
              "Finalized reports only · Filter across any criteria and download executive Excel (.xlsx) or PDF reports including detailed salvage recovery lists.",
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            onClick={() => triggerDownload("pdf")}
            loading={downloading === "pdf"}
            disabled={loadingPreview || data.summary.totalReports === 0}
            icon={<FileText className="h-4 w-4 text-[color:var(--rep)]" />}
          >
            {tr("PDF አውርድ", "Export PDF")}
          </Button>
          <Button
            variant="primary"
            onClick={() => triggerDownload("xlsx")}
            loading={downloading === "xlsx"}
            disabled={loadingPreview || data.summary.totalReports === 0}
            icon={<FileSpreadsheet className="h-4 w-4" />}
          >
            {tr("Excel አውርድ (.xlsx)", "Export Excel (.xlsx)")}
          </Button>
        </div>
      </header>

      {/* Hairline 4-Column KPI Summary Strip */}
      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--card)] shadow-[var(--shadow-xs)]">
        <div className="grid grid-cols-2 sm:grid-cols-4 sm:divide-x sm:divide-[color:var(--line)]">
          <div className="px-5 py-4">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--success)]">
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>{tr("የተገኙ ሪፖርቶች", "Matching Reports")}</span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {data.summary.totalReports.toLocaleString()}
            </div>
          </div>

          <div className="border-l border-[color:var(--line)] px-5 py-4 sm:border-l-0">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--rep)]">
              <Package className="h-3.5 w-3.5" />
              <span>{tr("የሚለወጡ እቃዎች", "Replace Parts")}</span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {data.summary.totalReplaceItems.toLocaleString()}
            </div>
          </div>

          <div className="border-t border-[color:var(--line)] px-5 py-4 sm:border-t-0">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--fix)]">
              <Wrench className="h-3.5 w-3.5" />
              <span>{tr("የሚጠገኑ እቃዎች", "Repair Parts")}</span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {data.summary.totalRepairItems.toLocaleString()}
            </div>
          </div>

          <div className="border-l border-t border-[color:var(--line)] px-5 py-4 sm:border-l-0 sm:border-t-0">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--warn)]">
              <Recycle className="h-3.5 w-3.5" />
              <span>{tr("ሪከቨሪ (ቅሪት)", "Salvage Items")}</span>
            </span>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[color:var(--ink)]">
              {data.summary.totalSalvageItems.toLocaleString()}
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
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--mut)] mr-1">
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
                      ? "border-[color:var(--acc)] bg-[color:var(--acc-2)] text-[color:var(--acc)]"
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

        {/* Footer actions & itemized toggle */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line)] pt-3.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[color:var(--ink-2)]">
            <input
              type="checkbox"
              checked={filters.includeItems}
              onChange={(e) =>
                setFilters({ ...filters, includeItems: e.target.checked })
              }
              className="h-4 w-4 rounded border-[color:var(--line-2)]"
            />
            <span>
              {tr(
                "በExcel እና PDF ውስጥ የእቃዎችን ዝርዝር (Replace/Repair Breakdown) አካትት",
                "Include itemized parts breakdown in Excel & PDF exports",
              )}
            </span>
          </label>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={activeFilterCount === 0 && !loadingPreview}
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

      {/* Live Preview: Finalized Reports & Detailed Salvage Items */}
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
                  {tr("የቅሪት (Salvage) እቃዎች ዝርዝር", "Salvage Items Detail")} ({data.salvageItems.length})
                </span>
              </button>
            </div>
            {loadingPreview && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[color:var(--acc)]" />
            )}
          </div>

          <span className="font-mono text-xs tabular-nums text-[color:var(--mut)]">
            {previewTab === "reports"
              ? `${data.rows.length.toLocaleString()} ${tr(
                  "ሪፖርቶች",
                  data.rows.length === 1 ? "report" : "reports",
                )}`
              : `${data.salvageItems.length.toLocaleString()} ${tr(
                  "ቅሪት እቃዎች",
                  data.salvageItems.length === 1 ? "salvage item" : "salvage items",
                )}`}
          </span>
        </div>

        {previewTab === "reports" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
                <tr>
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
                      colSpan={isSurveyor ? 9 : 10}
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

                {data.rows.map((r) => (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-[color:var(--bg)]/60"
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link
                        href={`/${locale}/reports/${r.id}`}
                        className="font-mono text-xs font-semibold text-[color:var(--acc)] hover:underline"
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
                        <span className="font-medium text-[color:var(--acc)]">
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
                      <span className="font-semibold text-[color:var(--fix)]">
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
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[color:var(--acc-line)] bg-[color:var(--acc-2)] px-2 text-xs font-medium text-[color:var(--acc)] hover:opacity-90"
                        >
                          <span>{tr("ክፈት", "Open")}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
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
                          className="font-mono text-xs font-semibold text-[color:var(--acc)] hover:underline"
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
        )}
      </div>
    </div>
  );
}
