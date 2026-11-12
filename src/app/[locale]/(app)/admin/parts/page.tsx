import { requireRole } from "@/server/permissions";
import { listPartsPaged, listUnmatchedCustomParts } from "@/server/queries/parts";
import { AdminPartsTable } from "@/components/AdminPartsTable";
import Link from "next/link";
import { can, requireCapability } from "@/server/permissions";

export default async function AdminPartsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; active?: string; page?: string; size?: string }>;
}) {
  const { locale } = await params;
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
    <section className="space-y-4">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{tr("የእቃዎች ዝርዝር", "Parts catalogue")}</h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(`${total.toLocaleString()} እቃዎች · ሰርቬየሮች ሪፖርት ሲፈጥሩ የሚጠቀሙበት`, `${total.toLocaleString()} parts · used by surveyors when creating reports`)}
          </p>
        </div>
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