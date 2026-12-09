import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, isUsingMockDb } from "~db/index";
import { appSettings, auditLog, partTranslations, parts } from "~db/schema";
import type { Tx } from "@/server/audit";
import { UserError } from "@/lib/action-result";
import { autoPromoteSettingsSchema } from "@/lib/zod";

export const PARTS_AUTO_PROMOTE_KEY = "parts_auto_promote";

export type AutoPromoteSettings = {
  enabled: boolean;
  threshold: number;
};

export const DEFAULT_AUTO_PROMOTE_SETTINGS: AutoPromoteSettings = {
  enabled: false,
  threshold: 3,
};

export function normalizePartLabel(raw: string | null | undefined): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim();
}

function parseSettingsValue(raw: unknown): AutoPromoteSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AUTO_PROMOTE_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const enabled = Boolean(obj.enabled ?? false);
  const rawThreshold = Number(obj.threshold ?? DEFAULT_AUTO_PROMOTE_SETTINGS.threshold);
  const threshold =
    Number.isFinite(rawThreshold) && rawThreshold >= 1
      ? Math.min(100, Math.floor(rawThreshold))
      : DEFAULT_AUTO_PROMOTE_SETTINGS.threshold;
  return { enabled, threshold };
}

export async function getAutoPromoteSettings(
  executor: Pick<typeof db, "select"> = db,
): Promise<AutoPromoteSettings> {
  try {
    const [row] = await executor
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, PARTS_AUTO_PROMOTE_KEY))
      .limit(1);
    return parseSettingsValue(row?.value);
  } catch {
    // Graceful fallback if app_settings migration hasn't been applied yet
    return { ...DEFAULT_AUTO_PROMOTE_SETTINGS };
  }
}

export async function findExistingCatalogPartId(
  tx: Tx,
  cleanEn: string,
  cleanAm: string,
  onlyActive = false,
): Promise<string | null> {
  if (!cleanEn && !cleanAm) return null;
  const res = onlyActive
    ? await tx.execute<{ part_id: string }>(sql`
        /* find_part_by_norm */
        SELECT pt.part_id
        FROM part_translations pt
        JOIN parts p ON p.id = pt.part_id
        WHERE p.is_active = true
          AND (
            (${cleanEn} <> '' AND pt.name_norm = fold_text(${cleanEn}))
            OR (${cleanAm} <> '' AND pt.name_norm = fold_text(${cleanAm}))
          )
        LIMIT 1
      `)
    : await tx.execute<{ part_id: string }>(sql`
        /* find_part_by_norm */
        SELECT pt.part_id
        FROM part_translations pt
        WHERE (${cleanEn} <> '' AND pt.name_norm = fold_text(${cleanEn}))
           OR (${cleanAm} <> '' AND pt.name_norm = fold_text(${cleanAm}))
        LIMIT 1
      `);
  return res.rows[0]?.part_id ?? null;
}

export async function linkMatchingReportItems(
  tx: Tx,
  partId: string,
  cleanEn: string,
  cleanAm: string,
): Promise<number> {
  if (!cleanEn && !cleanAm) return 0;
  const res = await tx.execute<{ linked: number }>(sql`
    /* link_custom_part_items */
    WITH updated AS (
      UPDATE report_items ri
      SET part_id = ${partId}::uuid
      WHERE ri.part_id IS NULL
        AND coalesce(btrim(ri.names->>'en'), '') = ${cleanEn}
        AND coalesce(btrim(ri.names->>'am'), '') = ${cleanAm}
      RETURNING 1
    ),
    bump AS (
      UPDATE parts
      SET usage_count = usage_count + (SELECT count(*)::int FROM updated),
          updated_at = now()
      WHERE id = ${partId}::uuid
    )
    SELECT count(*)::int AS linked FROM updated
  `);
  return Number(res.rows[0]?.linked ?? 0);
}

export async function countUnmatchedCustomPartUses(
  tx: Tx,
  cleanEn: string,
  cleanAm: string,
): Promise<number> {
  if (!cleanEn && !cleanAm) return 0;
  const res = await tx.execute<{ cnt: number }>(sql`
    /* count_custom_part_uses */
    SELECT count(*)::int AS cnt
    FROM report_items ri
    WHERE ri.part_id IS NULL
      AND coalesce(btrim(ri.names->>'en'), '') = ${cleanEn}
      AND coalesce(btrim(ri.names->>'am'), '') = ${cleanAm}
  `);
  return Number(res.rows[0]?.cnt ?? 0);
}

export async function promoteCustomPartInTx(
  tx: Tx,
  actorId: string,
  en: string | null | undefined,
  am: string | null | undefined,
  opts?: { mode?: "manual" | "auto" },
): Promise<{ id: string; linked: number; alreadyExisted: boolean }> {
  const mode = opts?.mode ?? "manual";
  const cleanEn = normalizePartLabel(en);
  const cleanAm = normalizePartLabel(am);

  if (!cleanEn && !cleanAm) {
    throw new UserError("Please provide an English or Amharic part name.");
  }

  if (!isUsingMockDb()) {
    const lockKey = `promote:${cleanEn.toLowerCase()}::${cleanAm.toLowerCase()}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
  }

  const existingId = await findExistingCatalogPartId(tx, cleanEn, cleanAm, false);
  if (existingId) {
    const missingTr: Array<{ partId: string; lang: string; name: string }> = [];
    if (cleanEn) missingTr.push({ partId: existingId, lang: "en", name: cleanEn });
    if (cleanAm) missingTr.push({ partId: existingId, lang: "am", name: cleanAm });
    if (missingTr.length > 0) {
      await tx.insert(partTranslations).values(missingTr).onConflictDoNothing();
    }

    const linked = await linkMatchingReportItems(tx, existingId, cleanEn, cleanAm);
    if (mode === "manual" && linked === 0) {
      throw new UserError("A part with this name already exists in the catalogue.");
    }
    return { id: existingId, linked, alreadyExisted: true };
  }

  const searchText = [cleanEn, cleanAm].filter(Boolean).join(" ").toLowerCase();
  const [created] = await tx
    .insert(parts)
    .values({
      source: "promoted_custom",
      isActive: true,
      searchText,
      createdBy: actorId,
    })
    .returning({ id: parts.id });

  const trValues: Array<{ partId: string; lang: string; name: string }> = [];
  if (cleanEn) trValues.push({ partId: created.id, lang: "en", name: cleanEn });
  if (cleanAm) trValues.push({ partId: created.id, lang: "am", name: cleanAm });
  await tx.insert(partTranslations).values(trValues);

  const linked = await linkMatchingReportItems(tx, created.id, cleanEn, cleanAm);
  return { id: created.id, linked, alreadyExisted: false };
}

export async function autoPromoteQualifyingCustomParts(
  tx: Tx,
  actorId: string,
  threshold: number,
): Promise<{ promotedCount: number; linkedItemsCount: number; promotedPartIds: string[] }> {
  const safeThreshold = Math.max(1, Math.min(100, Math.floor(threshold)));
  const candidates = await tx.execute<{
    en: string | null;
    am: string | null;
    times_used: number;
  }>(sql`
    /* qualifying_custom_parts */
    SELECT
      nullif(btrim(ri.names->>'en'), '') AS en,
      nullif(btrim(ri.names->>'am'), '') AS am,
      count(*)::int AS times_used
    FROM report_items ri
    WHERE ri.part_id IS NULL
      AND (coalesce(btrim(ri.names->>'en'), '') <> '' OR coalesce(btrim(ri.names->>'am'), '') <> '')
    GROUP BY 1, 2
    HAVING count(*) >= ${safeThreshold}
    ORDER BY times_used DESC
  `);

  let promotedCount = 0;
  let linkedItemsCount = 0;
  const promotedPartIds: string[] = [];

  for (const row of candidates.rows) {
    const cleanEn = normalizePartLabel(row.en);
    const cleanAm = normalizePartLabel(row.am);
    if (!cleanEn && !cleanAm) continue;

    const res = await promoteCustomPartInTx(tx, actorId, cleanEn, cleanAm, {
      mode: "auto",
    });
    if (!res.alreadyExisted || res.linked > 0) {
      promotedCount += 1;
      linkedItemsCount += res.linked;
      promotedPartIds.push(res.id);
    }
  }

  return { promotedCount, linkedItemsCount, promotedPartIds };
}

export async function saveAutoPromoteSettingsInTx(
  tx: Tx,
  actor: { id: string; email?: string | null },
  raw: unknown,
): Promise<{
  settings: AutoPromoteSettings;
  autoPromotedCount: number;
  linkedItemsCount: number;
}> {
  const settings = autoPromoteSettingsSchema.parse(raw);
  const prev = await getAutoPromoteSettings(tx);

  await tx
    .insert(appSettings)
    .values({
      key: PARTS_AUTO_PROMOTE_KEY,
      value: settings,
      updatedBy: actor.id,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: settings,
        updatedBy: actor.id,
        updatedAt: new Date(),
      },
    });

  if (prev.enabled !== settings.enabled || prev.threshold !== settings.threshold) {
    await tx.insert(auditLog).values({
      actorId: actor.id,
      actorEmail: actor.email ?? null,
      entity: "app_settings",
      entityId: PARTS_AUTO_PROMOTE_KEY,
      action: "UPDATE",
      changes: { old: { value: prev }, new: { value: settings } },
      diff: {
        enabled: { from: prev.enabled, to: settings.enabled },
        threshold: { from: prev.threshold, to: settings.threshold },
      },
      rowPk: { key: PARTS_AUTO_PROMOTE_KEY },
    });
  }

  let autoPromotedCount = 0;
  let linkedItemsCount = 0;
  if (settings.enabled) {
    const res = await autoPromoteQualifyingCustomParts(tx, actor.id, settings.threshold);
    autoPromotedCount = res.promotedCount;
    linkedItemsCount = res.linkedItemsCount;
  }

  return { settings, autoPromotedCount, linkedItemsCount };
}

export async function maybeAutoPromoteOnItemInsert(
  tx: Tx,
  actorId: string,
  names: Record<string, string>,
): Promise<{ promoted: boolean; partId: string | null }> {
  const settings = await getAutoPromoteSettings(tx);
  if (!settings.enabled) {
    return { promoted: false, partId: null };
  }

  const cleanEn = normalizePartLabel(names.en);
  const cleanAm = normalizePartLabel(names.am);
  if (!cleanEn && !cleanAm) {
    return { promoted: false, partId: null };
  }

  // If this name already exists in the active master catalogue, link immediately
  const existingActiveId = await findExistingCatalogPartId(tx, cleanEn, cleanAm, true);
  if (existingActiveId) {
    const missingTr: Array<{ partId: string; lang: string; name: string }> = [];
    if (cleanEn) missingTr.push({ partId: existingActiveId, lang: "en", name: cleanEn });
    if (cleanAm) missingTr.push({ partId: existingActiveId, lang: "am", name: cleanAm });
    if (missingTr.length > 0) {
      await tx.insert(partTranslations).values(missingTr).onConflictDoNothing();
    }
    await linkMatchingReportItems(tx, existingActiveId, cleanEn, cleanAm);
    return { promoted: true, partId: existingActiveId };
  }

  const uses = await countUnmatchedCustomPartUses(tx, cleanEn, cleanAm);
  if (uses >= settings.threshold) {
    const res = await promoteCustomPartInTx(tx, actorId, cleanEn, cleanAm, {
      mode: "auto",
    });
    return { promoted: true, partId: res.id };
  }

  return { promoted: false, partId: null };
}
