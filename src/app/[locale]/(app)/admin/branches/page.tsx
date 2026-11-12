import { Ban, Building2, CheckCircle2 } from "lucide-react";
import { isLocale, type Locale } from "@/lib/i18n";
import { requireRole } from "@/server/permissions";
import { listBranches } from "@/server/queries/branches";
import { StatusTag } from "@/components/ui/StatusTag";

export default async function AdminBranches({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requireRole("admin");
  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  const rows = await listBranches();

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {tr("ቅርንጫፎች", "Branches")}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {tr(
              `${rows.length} የተመዘገቡ ቅርንጫፎች`,
              `${rows.length} configured branches · used for report numbering`,
            )}
          </p>
        </div>
      </header>

      <div className="overflow-hidden rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-xs)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[color:var(--line)] bg-[color:var(--bg)] text-left text-[11px] font-semibold uppercase tracking-wider text-[color:var(--mut)]">
              <tr>
                <th className="w-28 px-4 py-3 whitespace-nowrap">
                  {tr("ኮድ", "Code")}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">English</th>
                <th className="px-4 py-3 whitespace-nowrap">አማርኛ</th>
                <th className="w-32 px-4 py-3 whitespace-nowrap">
                  {tr("ሁኔታ", "Status")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--line)]">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-14 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--surface-subtle)] text-[color:var(--mut)]">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-medium text-[color:var(--ink)]">
                        {tr("ምንም ቅርንጫፍ የለም", "No branches found")}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
              {rows.map((b) => (
                <tr
                  key={b.id}
                  className="transition-colors hover:bg-[color:var(--bg)]/60"
                >
                  <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-[color:var(--ink)]">
                    {b.code}
                  </td>
                  <td className="px-4 py-3 font-medium text-[color:var(--ink)]">
                    {b.names.en ?? "—"}
                  </td>
                  <td className="px-4 py-3 font-ethiopic text-[color:var(--ink-2)]">
                    {b.names.am ?? "—"}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {b.isActive ? (
                      <StatusTag
                        tone="success"
                        icon={<CheckCircle2 className="h-3 w-3" />}
                      >
                        {tr("ንቁ", "Active")}
                      </StatusTag>
                    ) : (
                      <StatusTag
                        tone="neutral"
                        icon={<Ban className="h-3 w-3" />}
                      >
                        {tr("የተዘጋ", "Inactive")}
                      </StatusTag>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}