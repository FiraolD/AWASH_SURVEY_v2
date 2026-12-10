import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "~db/index";
import { auditLog, partTranslations, surveyReports } from "~db/schema";
import type { AuditCtx } from "@/lib/audit-describe";

export type AuditFilters = {
  entity?: string;
  actorEmail?: string;
  action?: "INSERT" | "UPDATE" | "DELETE";
  entityId?: string;
  reportNo?: string;
  page?: number;
  pageSize?: number;
};

export type AuditRow = {
  id: number;
  at: string;
  actor_id: string | null;
  actor_email: string | null;
  entity: string;
  entity_id: string;
  action: string;
  changes: unknown;
  diff: Record<string, { from: unknown; to: unknown }> | null;
  row_pk: Record<string, string> | null;
  ctx?: AuditCtx;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** report_items rows keep the report id inside the changed record (flat for INSERT/DELETE, old/new for UPDATE). */
const REPORT_ID_OF_ITEM = sql`coalesce(changes->>'report_id', changes->'new'->>'report_id', changes->'old'->>'report_id')`;

export async function listAuditEntries(filters: AuditFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 30));
  const offset = (page - 1) * pageSize;

  const conds: ReturnType<typeof sql>[] = [];
  if (filters.entity) conds.push(sql`entity = ${filters.entity}`);
  if (filters.action) conds.push(sql`action = ${filters.action}`);
  if (filters.entityId) conds.push(sql`entity_id = ${filters.entityId}`);
  if (filters.actorEmail) conds.push(sql`actor_email ilike ${"%" + filters.actorEmail + "%"}`);

  // everything that happened to one report (header + its parts)
  if (filters.reportNo?.trim()) {
    const [rep] = await db
      .select({ id: surveyReports.id })
      .from(surveyReports)
      .where(eq(surveyReports.reportNo, filters.reportNo.trim().toUpperCase()))
      .limit(1);
    conds.push(
      rep
        ? sql`((entity = 'survey_reports' and entity_id = ${rep.id}) or (entity = 'report_items' and ${REPORT_ID_OF_ITEM} = ${rep.id}))`
        : sql`false`,
    );
  }

  const where = conds.length ? sql`where ${sql.join(conds, sql` and `)}` : sql``;

  const [rows, countRes] = await Promise.all([
    db.execute<AuditRow>(sql`
      select id, at, actor_id, actor_email, entity, entity_id, action,
             changes, diff, row_pk
      from audit_log
      ${where}
      order by at desc
      limit ${pageSize} offset ${offset}
    `),
    db.execute<{ count: number }>(
      sql`select count(*)::int as count from audit_log ${where}`,
    ),
  ]);

  const [{ count }] = countRes.rows;

  return { rows: await enrich(rows.rows), total: count, page, pageSize };
}

/** Adds the report number / part name each entry refers to, so the log can say "… in report AHO-2026-00031". */
async function enrich(rows: AuditRow[]): Promise<AuditRow[]> {
  const pick = (r: AuditRow, key: string): string | undefined => {
    const c = r.changes as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    return c?.[key] ?? c?.new?.[key] ?? c?.old?.[key];
  };

  const reportIds = new Set<string>();
  const partIds = new Set<string>();
  for (const r of rows) {
    const rid = r.entity === "survey_reports" ? r.entity_id : r.entity === "report_items" ? pick(r, "report_id") : undefined;
    if (rid && UUID.test(rid)) reportIds.add(rid);
    if (r.entity === "parts" && UUID.test(r.entity_id)) partIds.add(r.entity_id);
  }

  const [reports, names] = await Promise.all([
    reportIds.size
      ? db
          .select({ id: surveyReports.id, reportNo: surveyReports.reportNo, plateNo: surveyReports.plateNo })
          .from(surveyReports)
          .where(inArray(surveyReports.id, [...reportIds]))
      : Promise.resolve([]),
    partIds.size
      ? db
          .select({ partId: partTranslations.partId, lang: partTranslations.lang, name: partTranslations.name })
          .from(partTranslations)
          .where(inArray(partTranslations.partId, [...partIds]))
      : Promise.resolve([]),
  ]);

  const byReport = new Map(reports.map((x) => [x.id, x]));
  const byPart = new Map<string, string>();
  for (const n of names) if (!byPart.has(n.partId) || n.lang === "en") byPart.set(n.partId, n.name);

  return rows.map((r) => {
    const rid = r.entity === "survey_reports" ? r.entity_id : r.entity === "report_items" ? pick(r, "report_id") : undefined;
    const rep = rid ? byReport.get(rid) : undefined;
    const ctx: AuditCtx = {
      reportId: rid && rep ? rid : undefined, // only link reports that still exist
      reportNo: rep?.reportNo ?? pick(r, "report_no") ?? null,
      plateNo: rep?.plateNo ?? null,
      partName: r.entity === "parts" ? byPart.get(r.entity_id) ?? null : null,
    };
    return { ...r, ctx };
  });
}

export async function listAuditForEntity(entity: string, entityId: string) {
  return db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.entity, entity), eq(auditLog.entityId, entityId)))
    .orderBy(desc(auditLog.at))
    .limit(200);
}

/**
 * Timeline for one report: every change to the report header AND every
 * change to any of its items. Useful on the report preview page.
 */
export async function listAuditForReport(reportId: string) {
  const rows = await db.execute<{
    id: number;
    at: string;
    actor_email: string | null;
    entity: string;
    entity_id: string;
    action: string;
    diff: Record<string, { from: unknown; to: unknown }> | null;
  }>(sql`
    select id, at, actor_email, entity, entity_id, action, diff
    from audit_log
    where (entity = 'survey_reports' and entity_id = ${reportId})
       or (entity = 'report_items' and ${REPORT_ID_OF_ITEM} = ${reportId})
    order by at asc
  `);
  return rows.rows;
}

export async function listRecentActors() {
  const rows = await db.execute<{ actor_email: string; n: number }>(sql`
    select actor_email, count(*)::int as n
    from audit_log
    where actor_email is not null
      and at > now() - interval '90 days'
    group by actor_email
    order by n desc
    limit 30
  `);
  return rows.rows;
}
