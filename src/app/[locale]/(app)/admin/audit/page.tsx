import { requireRole } from "@/server/permissions";
import { listAuditEntries } from "@/server/queries/audit";
import { AuditFiltersBar } from "@/components/AuditFiltersBar";
import { AuditLogTable } from "@/components/AuditLogTable";
import { getMessages, isLocale, type Locale } from "@/lib/i18n";

export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    entity?: string;
    actor?: string;
    action?: string;
    report?: string;
    page?: string;
  }>;
}) {
  const { locale } = await params;
  await requireRole("admin");
  const sp = await searchParams;
  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const messages = getMessages(currentLocale);
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);

  const { rows, total, page, pageSize } = await listAuditEntries({
    entity: sp.entity,
    actorEmail: sp.actor,
    reportNo: sp.report,
    action: sp.action as "INSERT" | "UPDATE" | "DELETE" | undefined,
    page: sp.page ? Number(sp.page) : 1,
  });

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line)] pb-5">
        <div className="space-y-1">
          <h1 className="text-balance text-2xl font-bold tracking-tight text-[color:var(--ink)] sm:text-3xl">
            {messages.audit.title}
          </h1>
          <p className="text-sm text-[color:var(--mut)]">
            {messages.audit.subtitle}
          </p>
        </div>
        <span className="text-xs font-medium tabular-nums text-[color:var(--mut)]">
          {total.toLocaleString()} {tr("መዝገቦች", total === 1 ? "entry" : "entries")}
        </span>
      </header>

      <AuditFiltersBar
        labels={{
          filterEntity: messages.audit.filterEntity,
          filterActor: messages.audit.filterActor,
          filterAction: messages.audit.filterAction,
          apply: messages.audit.recent,
          clear: tr("አጽዳ", "Clear"),
        }}
      />

      <AuditLogTable
        rows={rows}
        locale={currentLocale}
        page={page}
        pageSize={pageSize}
        total={total}
      />
    </section>
  );
}