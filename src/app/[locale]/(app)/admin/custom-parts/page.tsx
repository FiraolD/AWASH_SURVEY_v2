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
    </section>
  );
}
