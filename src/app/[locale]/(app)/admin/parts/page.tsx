import Link from "next/link";
import { PackagePlus } from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";
import { can, requireCapability } from "@/server/permissions";
import {
  getAutoPromoteSettings,
  listPartsPaged,
  listUnmatchedCustomParts,
} from "@/server/queries/parts";
import { AdminPartsTable } from "@/components/AdminPartsTable";
import { AutoPromotePanel } from "@/components/AutoPromotePanel";

export default async function AdminPartsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    active?: string;
    page?: string;
    size?: string;
  }>;
}) {
  const { locale } = await params;
  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  const user = await requireCapability("parts.view");
  const canEdit = can(user.role, "parts.edit");
  const sp = await searchParams;
  const [unmatched, autoPromoteSettings, paged] = await Promise.all([
    canEdit ? listUnmatchedCustomParts() : Promise.resolve([]),
    canEdit ? getAutoPromoteSettings() : Promise.resolve(null),
    listPartsPaged({
      q: sp.q,
      active: (sp.active as "all" | "active" | "inactive") ?? "all",
      page: sp.page ? Number(sp.page) : 1,
      pageSize: sp.size ? Number(sp.size) : 25,
    }),
  ]);
  const waiting = unmatched.length;
  const qualifyingWaiting = autoPromoteSettings
    ? unmatched.filter((u) => u.timesUsed >= autoPromoteSettings.threshold).length
    : 0;
  const { rows, total, page, pageSize } = paged;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {tr("የመለዋወጫ እቃዎች ዝርዝር", "Parts catalogue")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              `${total.toLocaleString()} እቃዎች · ሰርቬየሮች ሪፖርት ሲያዘጋጁ የሚጠቀሙበት ዝርዝር`,
              `${total.toLocaleString()} parts · used by surveyors when creating reports`,
            )}
          </p>
        </div>

        {can(user.role, "parts.edit") && (
          <Link
            href={`/${currentLocale}/admin/custom-parts`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-3 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] whitespace-nowrap"
          >
            <PackagePlus className="h-3.5 w-3.5 text-[color:var(--mut)]" />
            <span>{tr("በእጅ የተጨመሩ እቃዎች", "Review custom parts")}</span>
          </Link>
        )}
      </header>

      {canEdit && autoPromoteSettings && (
        <AutoPromotePanel
          initialEnabled={autoPromoteSettings.enabled}
          initialThreshold={autoPromoteSettings.threshold}
          qualifyingCount={qualifyingWaiting}
          locale={currentLocale}
        />
      )}

      {waiting > 0 && (
        <Link
          href={`/${currentLocale}/admin/custom-parts`}
          className="flex items-center justify-between gap-3 rounded-[var(--r-lg)] border border-[color:var(--warn-line)] bg-[color:var(--warn-2)] px-4 py-3 text-sm text-[color:var(--warn)] hover:underline"
        >
          <span>
            {tr(
              `${waiting} በእጅ የተጻፉ እቃዎች ወደ ዝርዝሩ እንዲጨመሩ ይጠብቃሉ`,
              `${waiting} manually typed part${waiting === 1 ? "" : "s"} waiting to be added to the catalogue`,
            )}
          </span>
          <span className="font-medium">{tr("ይመልከቱ →", "Review →")}</span>
        </Link>
      )}

      <AdminPartsTable
        rows={rows.map((r) => ({
          id: r.id,
          code: r.code,
          en: r.en ?? "",
          am: r.am ?? "",
          isActive: r.is_active,
          usageCount: r.usage_count,
          source: r.source,
        }))}
        total={total}
        page={page}
        pageSize={pageSize}
      />
    </section>
  );
}