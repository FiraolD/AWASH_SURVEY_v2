import { requireRole } from "@/server/permissions";
import { listAuditEntries } from "@/server/queries/audit";
import { AuditLogTable } from "@/components/AuditLogTable";
import { Pagination } from "@/components/ui/Pagination";
import { getMessages } from "@/lib/i18n";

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
  const messages = getMessages(locale);
  const tr = (am: string, en: string) => (locale === "am" ? am : en);

  const { rows, total, page, pageSize } = await listAuditEntries({
    entity: sp.entity,
    actorEmail: sp.actor,
    reportNo: sp.report,
    action: sp.action as "INSERT" | "UPDATE" | "DELETE" | undefined,
    page: sp.page ? Number(sp.page) : 1,
  });

  return (
    <section className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          {messages.audit.title}
        </h1>
        <p className="text-sm text-[color:var(--mut)]">
          {messages.audit.subtitle}
        </p>
      </header>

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

      <AuditLogTable rows={rows} locale={locale} />

      <div className="rounded-[var(--r-lg)] border border-[color:var(--line)] bg-white shadow-[var(--shadow-sm)]">
        <Pagination page={page} pageSize={pageSize} total={total} />
      </div>
    </section>
  );
}