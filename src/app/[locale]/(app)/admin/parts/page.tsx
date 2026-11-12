<<<<<<< HEAD
import { requireRole } from "@/server/permissions";
import { listPartsPaged, listUnmatchedCustomParts } from "@/server/queries/parts";
import { AdminPartsTable } from "@/components/AdminPartsTable";
import Link from "next/link";
import { can, requireCapability } from "@/server/permissions";
=======
import Link from "next/link";
import { PackagePlus } from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";
import { requireCapability } from "@/server/permissions";
import { listPartsPaged } from "@/server/queries/parts";
import { AdminPartsTable } from "@/components/AdminPartsTable";
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2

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
<<<<<<< HEAD
=======
  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
  const user = await requireCapability("parts.view");
  const sp = await searchParams;
  const tr = (am: string, en: string) => (locale === "am" ? am : en);
  const waiting = can(user.role, "parts.edit") ? (await listUnmatchedCustomParts()).length : 0;

  const { rows, total, page, pageSize } = await listPartsPaged({
    q: sp.q,
    active: (sp.active as "all" | "active" | "inactive") ?? "all",
    page: sp.page ? Number(sp.page) : 1,
    pageSize: sp.size ? Number(sp.size) : 25,
  });

  return (
<<<<<<< HEAD
    <section className="space-y-4">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{tr("የእቃዎች ዝርዝር", "Parts catalogue")}</h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(`${total.toLocaleString()} እቃዎች · ሰርቬየሮች ሪፖርት ሲፈጥሩ የሚጠቀሙበት`, `${total.toLocaleString()} parts · used by surveyors when creating reports`)}
=======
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
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
          </p>
        </div>

        {user.role === "admin" && (
          <Link
            href={`/${currentLocale}/admin/custom-parts`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-white px-3 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] whitespace-nowrap"
          >
            <PackagePlus className="h-3.5 w-3.5 text-[color:var(--mut)]" />
            <span>{tr("በእጅ የተጨመሩ እቃዎች", "Review custom parts")}</span>
          </Link>
        )}
      </header>

      {waiting > 0 && (
        <Link
          href={`/${locale}/admin/custom-parts`}
          className="flex items-center justify-between gap-3 rounded-[var(--r-lg)] border border-[#fde68a] bg-[color:var(--warn-2)] px-4 py-3 text-sm text-[color:var(--warn)] hover:underline"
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