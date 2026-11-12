<<<<<<< HEAD
import { requireCapability } from "@/server/permissions";
import { listUnmatchedCustomParts } from "@/server/queries/parts";
import { CustomPartsTable } from "@/components/CustomPartsTable";

export default async function CustomParts({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireCapability("parts.edit");
  const rows = await listUnmatchedCustomParts();
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  return (
    <section className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{tr("በእጅ የተጻፉ እቃዎች", "Manually typed parts")}</h1>
        <p className="text-sm text-[color:var(--mut)]">
          {tr(
            "ሰርቬየሮች በዝርዝሩ ውስጥ ያላገኟቸው እና በእጃቸው የጻፏቸው እቃዎች። ሁለቱንም ስሞች አስተካክለው ወደ ዝርዝሩ ይጨምሩ።",
            "Parts surveyors could not find in the catalogue and typed by hand. Check both names, then add them so everyone can find them next time.",
          )}
        </p>
      </header>
      <CustomPartsTable
        locale={locale}
        rows={rows.map((r) => ({ en: r.en ?? "", am: r.am ?? "", timesUsed: r.timesUsed, lastUsed: r.lastUsed }))}
      />
=======
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";
import { requireRole } from "@/server/permissions";
import { listUnmatchedCustomParts } from "@/server/queries/parts";
import { CustomPartsTable } from "@/components/CustomPartsTable";

export default async function CustomParts({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requireRole("admin");

  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);
  const rows = await listUnmatchedCustomParts();

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {tr("በእጅ የተጨመሩ እቃዎች", "Custom parts review")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              `${rows.length} በዝርዝሩ ያልተካተቱ እቃዎች · ወደ ዋናው ዝርዝር ለማካተት ይገምግሙ`,
              `${rows.length} manually typed entries awaiting promotion to the parts catalogue`,
            )}
          </p>
        </div>

        <Link
          href={`/${currentLocale}/admin/parts`}
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-white px-3 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{tr("ወደ እቃዎች ዝርዝር", "Back to parts")}</span>
        </Link>
      </header>

      <CustomPartsTable rows={rows} locale={currentLocale} />
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
    </section>
  );
}
