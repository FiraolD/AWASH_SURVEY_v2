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
<<<<<<< HEAD
  const messages = getMessages(locale);
  const tr = (am: string, en: string) => (locale === "am" ? am : en);
=======

  const currentLocale: Locale = isLocale(locale) ? locale : "am";
  const messages = getMessages(currentLocale);
  const tr = (am: string, en: string) => (currentLocale === "am" ? am : en);
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2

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

<<<<<<< HEAD
      <form className="grid grid-cols-1 gap-3 rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white p-3 shadow-[var(--shadow-sm)] sm:grid-cols-2 lg:grid-cols-5">
        <select
          name="entity"
          defaultValue={sp.entity ?? ""}
          className="rounded-[var(--r)] border border-[color:var(--line-2)] bg-white px-3 py-2 text-sm"
          aria-label={messages.audit.filterEntity}
        >
          <option value="">{messages.audit.filterEntity}</option>
          <option value="survey_reports">{tr("ሪፖርቶች", "Reports")}</option>
          <option value="report_items">{tr("በሪፖርት ውስጥ ያሉ እቃዎች", "Parts in reports")}</option>
          <option value="parts">{tr("የእቃዎች ዝርዝር", "Parts catalogue")}</option>
          <option value="part_translations">{tr("የእቃ ስሞች", "Part names")}</option>
          <option value="users">{tr("ተጠቃሚዎች", "Users")}</option>
          <option value="branches">{tr("ቅርንጫፎች", "Branches")}</option>
          <option value="sql_console">{tr("SQL ኮንሶል", "SQL console")}</option>
          <option value="sql_migration">{tr("ማይግሬሽኖች", "Migrations")}</option>
        </select>
        <input
          name="actor"
          defaultValue={sp.actor ?? ""}
          placeholder={messages.audit.filterActor}
          className="rounded-[var(--r)] border border-[color:var(--line-2)] bg-white px-3 py-2 text-sm"
        />
        <input
          name="report"
          defaultValue={sp.report ?? ""}
          placeholder={tr("የሪፖርት ቁጥር (ለምሳሌ AHO-2026-00031)", "Report no. (e.g. AHO-2026-00031)")}
          className="rounded-[var(--r)] border border-[color:var(--line-2)] bg-white px-3 py-2 font-mono text-sm"
        />
        <select
          name="action"
          defaultValue={sp.action ?? ""}
          className="rounded-[var(--r)] border border-[color:var(--line-2)] bg-white px-3 py-2 text-sm"
          aria-label={messages.audit.filterAction}
        >
          <option value="">{messages.audit.filterAction}</option>
          <option value="INSERT">{tr("ተፈጠረ", "Created")}</option>
          <option value="UPDATE">{tr("ተስተካክሏል", "Updated")}</option>
          <option value="DELETE">{tr("ተሰርዟል", "Deleted")}</option>
        </select>
        <button className="rounded-[var(--r)] bg-[color:var(--acc)] px-4 py-2 text-sm font-medium text-white">
          {messages.audit.recent}
        </button>
      </form>
=======
      <AuditFiltersBar
        labels={{
          filterEntity: messages.audit.filterEntity,
          filterActor: messages.audit.filterActor,
          filterAction: messages.audit.filterAction,
          apply: messages.audit.recent,
          clear: tr("አጽዳ", "Clear"),
        }}
      />
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2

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