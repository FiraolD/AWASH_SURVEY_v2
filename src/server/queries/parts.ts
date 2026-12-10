import "server-only";
import { sql, eq, desc } from "drizzle-orm";
import { db } from "~db/index";
import { parts, partTranslations } from "~db/schema";
import {
  getAutoPromoteSettings,
  type AutoPromoteSettings,
} from "@/server/parts/autoPromote";

export { getAutoPromoteSettings, type AutoPromoteSettings };

export type PartHit = {
  id: string;
  names: Record<string, string>;
  usageCount: number;
};

const PARTS_CACHE_TTL_MS = 60_000;

export type UnmatchedCustomPartRow = {
  en: string | null;
  am: string | null;
  timesUsed: number;
  dateAdded: string | null;
  lastUsed: string | null;
  surveyorName: string | null;
};

type PartsCacheStore = {
  topParts: Map<number, { rows: PartHit[]; expiresAt: number }>;
};

const gParts = globalThis as unknown as { __awashPartsCache?: PartsCacheStore };
function getPartsCache(): PartsCacheStore {
  if (!gParts.__awashPartsCache) {
    gParts.__awashPartsCache = {
      topParts: new Map(),
    };
  }
  return gParts.__awashPartsCache;
}

export function invalidatePartsCache() {
  getPartsCache().topParts.clear();
}

export async function searchParts(q: string, limit = 40): Promise<PartHit[]> {
  const rows = await db.execute<{ part_id: string; names: Record<string, string>; usage_count: number }>(
    sql`SELECT * FROM search_parts(${q}, ${limit})`,
  );
  return rows.rows.map((r) => ({ id: r.part_id, names: r.names, usageCount: r.usage_count }));
}

// ADDED: Fetch top used parts for the empty search state (cached for 60s)
export async function listTopParts(limit: number = 24): Promise<PartHit[]> {
  const now = Date.now();
  const topPartsCache = getPartsCache().topParts;
  const cached = topPartsCache.get(limit);
  if (cached && cached.expiresAt > now) {
    return cached.rows;
  }

  const rows = await db.execute<{
    part_id: string;
    names: Record<string, string>;
    usage_count: number;
  }>(sql`
    SELECT 
      p.id as part_id, 
      jsonb_object_agg(pt.lang, pt.name) as names,
      p.usage_count
    FROM parts p
    JOIN part_translations pt ON pt.part_id = p.id
    WHERE p.is_active = true
    GROUP BY p.id
    ORDER BY p.usage_count DESC, p.created_at DESC
    LIMIT ${limit}
  `);

  const mapped = rows.rows.map((r) => ({
    id: r.part_id,
    names: r.names,
    usageCount: r.usage_count,
  }));
  getPartsCache().topParts.set(limit, { rows: mapped, expiresAt: now + PARTS_CACHE_TTL_MS });
  return mapped;
}

export async function listPartsAdmin(limit = 200) {
  const rows = await db
    .select({
      id: parts.id,
      usageCount: parts.usageCount,
      source: parts.source,
      en: sql<string>`max(case when ${partTranslations.lang} = 'en' then ${partTranslations.name} end)`,
      am: sql<string>`max(case when ${partTranslations.lang} = 'am' then ${partTranslations.name} end)`,
    })
    .from(parts)
    .leftJoin(partTranslations, eq(partTranslations.partId, parts.id))
    .groupBy(parts.id)
    .orderBy(desc(parts.usageCount))
    .limit(limit);
  return rows;
}

// Queries unmatched custom parts directly from report_items (safe even when v_custom_items_unmatched view isn't migrated)
export async function listUnmatchedCustomParts(): Promise<UnmatchedCustomPartRow[]> {
  type UnmatchedRow = {
    en: string | null;
    am: string | null;
    times_used: number;
    date_added: string | null;
    last_used: string | null;
    surveyor_name: string | null;
  };

  try {
    const rows = await db.execute<UnmatchedRow>(sql`
      /* v_custom_items_unmatched */
      SELECT
        nullif(btrim(ri.names->>'en'), '') AS en,
        nullif(btrim(ri.names->>'am'), '') AS am,
        count(*)::int AS times_used,
        min(ri.created_at)::text AS date_added,
        max(ri.created_at)::text AS last_used,
        (array_agg(u.full_name ORDER BY ri.created_at ASC) FILTER (WHERE u.full_name IS NOT NULL))[1] AS surveyor_name
      FROM report_items ri
      LEFT JOIN survey_reports sr ON sr.id = ri.report_id
      LEFT JOIN users u ON u.id = sr.surveyor_id
      WHERE ri.part_id IS NULL
        AND (coalesce(btrim(ri.names->>'en'), '') <> '' OR coalesce(btrim(ri.names->>'am'), '') <> '')
        AND NOT EXISTS (
          SELECT 1 FROM part_translations pt
          WHERE pt.name_norm = fold_text(
            CASE WHEN coalesce(btrim(ri.names->>'en'), '') <> '' THEN btrim(ri.names->>'en') ELSE btrim(ri.names->>'am') END
          )
        )
      GROUP BY 1, 2
      ORDER BY times_used DESC, max(ri.created_at) DESC
      LIMIT 500
    `);

    return rows.rows.map((r) => ({
      en: r.en,
      am: r.am,
      timesUsed: r.times_used,
      dateAdded: r.date_added,
      lastUsed: r.last_used,
      surveyorName: r.surveyor_name,
    }));
  } catch (error) {
    console.warn("Failed to fetch unmatched custom parts:", error);
    return [];
  }
}

export async function getPartNames(partId: string): Promise<Record<string, string>> {
  const rows = await db.select({ lang: partTranslations.lang, name: partTranslations.name })
    .from(partTranslations).where(eq(partTranslations.partId, partId));
  return Object.fromEntries(rows.map((r) => [r.lang, r.name]));
}

export async function listPartsPaged(opts: {
  q?: string;
  active?: "all" | "active" | "inactive";
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, opts.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conds: ReturnType<typeof sql>[] = [];

  if (opts.q) {
    const like = `%${opts.q.toLowerCase()}%`;
    conds.push(sql`exists (
      select 1
      from part_translations pt
      where pt.part_id = p.id
        and (lower(pt.name) like ${like} or pt.name_norm like ${like})
    )`);
  }
  if (opts.active === "active") conds.push(sql`p.is_active = true`);
  if (opts.active === "inactive") conds.push(sql`p.is_active = false`);

  const where = conds.length
    ? sql`where ${sql.join(conds, sql` and `)}`
    : sql``;

  const [rows, countRes] = await Promise.all([
    db.execute<{
      id: string;
      code: string | null;
      is_active: boolean;
      usage_count: number;
      source: string;
      en: string | null;
      am: string | null;
    }>(sql`
      select
        p.id, p.code, p.is_active, p.usage_count, p.source,
        max(case when pt.lang = 'en' then pt.name end) as en,
        max(case when pt.lang = 'am' then pt.name end) as am
      from parts p
      left join part_translations pt on pt.part_id = p.id
      ${where}
      group by p.id
      order by p.usage_count desc, p.created_at desc
      limit ${pageSize} offset ${offset}
    `),
    db.execute<{ count: number }>(sql`
      select count(*)::int as count
      from parts p
      ${where}
    `),
  ]);

  const count = Number(countRes.rows[0]?.count ?? 0);

  return { rows: rows.rows, total: count, page, pageSize };
}
