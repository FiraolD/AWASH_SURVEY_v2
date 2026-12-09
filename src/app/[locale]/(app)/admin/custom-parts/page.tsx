import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";
import { requireCapability } from "@/server/permissions";
import { getAutoPromoteSettings, listUnmatchedCustomParts } from "@/server/queries/parts";
import { AutoPromotePanel } from "@/components/AutoPromotePanel";
import { CustomPartsTable } from "@/components/CustomPartsTable";

export default async function CustomParts({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requireCapability("parts.edit");

  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);
  const [rows, autoPromoteSettings] = await Promise.all([
    listUnmatchedCustomParts(),
    getAutoPromoteSettings(),
  ]);
  const qualifyingCount = rows.filter(
    (r) => r.timesUsed >= autoPromoteSettings.threshold,
  ).length;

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
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--r)] border border-[color:var(--line)] bg-[color:var(--card)] px-3 text-xs font-medium text-[color:var(--ink-2)] hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--ink)] whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{tr("ወደ እቃዎች ዝርዝር", "Back to parts")}</span>
        </Link>
      </header>

      <AutoPromotePanel
        initialEnabled={autoPromoteSettings.enabled}
        initialThreshold={autoPromoteSettings.threshold}
        qualifyingCount={qualifyingCount}
        locale={currentLocale}
      />

      <CustomPartsTable
        rows={rows}
        locale={currentLocale}
        autoPromoteThreshold={autoPromoteSettings.threshold}
      />
    </section>
  );
}
