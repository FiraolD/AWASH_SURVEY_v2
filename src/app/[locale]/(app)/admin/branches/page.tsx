import { requireRole } from "@/server/permissions";
import { listBranchesAdmin } from "@/server/queries/branches";
import { BranchesTable } from "@/components/BranchesTable";

export default async function AdminBranches({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireRole("admin");
  const rows = await listBranchesAdmin();
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  return (
    <section className="space-y-6">
      <header className="border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {tr("ቅርንጫፎች", "Branches")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              "የቅርንጫፍ ኮድ በሪፖርት ቁጥር ውስጥ ይገባል። ሪፖርት ከተፈጠረበት በኋላ ኮዱ አይቀየርም፤ ስሙን ግን ማስተካከል ይቻላል።",
              "The branch code appears in report numbers. Once a branch has reports its code is locked; the names can always be edited.",
            )}
          </p>
        </div>
      </header>
      <BranchesTable rows={rows} locale={locale} />
    </section>
  );
}
