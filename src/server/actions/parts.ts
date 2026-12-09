"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { partTranslations, parts } from "~db/schema";
import { withActor } from "@/server/audit";
import { z } from "zod";
import { requireCapability } from "@/server/permissions";
import { invalidatePartsCache } from "@/server/queries/parts";
import {
  promoteCustomPartInTx,
  saveAutoPromoteSettingsInTx,
} from "@/server/parts/autoPromote";
import { UserError } from "@/lib/action-result";
import { safe } from "@/server/action-utils";

const partInput = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().max(64).optional().or(z.literal("")),
  en: z.string().trim().min(1, "English name is required").max(200),
  am: z.string().trim().min(1, "Amharic name is required").max(200),
  isActive: z.boolean().default(true),
});

async function upsertPartImpl(raw: unknown) {
  const user = await requireCapability("parts.edit");
  const data = partInput.parse(raw);

  const result = await withActor({ id: user.id, email: user.email }, async (tx) => {
    let partId = data.id;

    if (!partId) {
      const [row] = await tx
        .insert(parts)
        .values({
          code: data.code || null,
          isActive: data.isActive,
          source: "admin",
          createdBy: user.id,
        })
        .returning({ id: parts.id });
      partId = row.id;
    } else {
      await tx
        .update(parts)
        .set({ code: data.code || null, isActive: data.isActive })
        .where(eq(parts.id, partId));
    }

    for (const [lang, name] of [
      ["en", data.en],
      ["am", data.am],
    ] as const) {
      await tx
        .insert(partTranslations)
        .values({ partId, lang, name })
        .onConflictDoUpdate({
          target: [partTranslations.partId, partTranslations.lang],
          set: { name },
        });
    }

    return { id: partId };
  });

  invalidatePartsCache();
  revalidatePath("/[locale]/admin/parts", "page");
  return result;
}

async function setPartActiveImpl(id: string, active: boolean) {
  const user = await requireCapability("parts.edit");

  await withActor({ id: user.id, email: user.email }, async (tx) => {
    await tx.update(parts).set({ isActive: active }).where(eq(parts.id, id));
  });

  invalidatePartsCache();
  revalidatePath("/[locale]/admin/parts", "page");
  return { ok: true as const };
}

async function deletePartImpl(id: string) {
  const user = await requireCapability("parts.edit");

  await withActor({ id: user.id, email: user.email }, async (tx) => {
    await tx.update(parts).set({ isActive: false }).where(eq(parts.id, id));
  });

  invalidatePartsCache();
  revalidatePath("/[locale]/admin/parts", "page");
  return { ok: true as const };
}

async function promoteCustomPartImpl(en: string, am: string) {
  const user = await requireCapability("parts.edit");

  const result = await withActor({ id: user.id, email: user.email }, async (tx) => {
    return promoteCustomPartInTx(tx, user.id, en, am, { mode: "manual" });
  });

  invalidatePartsCache();
  revalidatePath("/[locale]/admin/custom-parts", "page");
  revalidatePath("/[locale]/admin/parts", "page");
  return result;
}

async function updateAutoPromoteSettingsImpl(raw: unknown) {
  const user = await requireCapability("parts.edit");

  const result = await withActor({ id: user.id, email: user.email }, async (tx) => {
    return saveAutoPromoteSettingsInTx(tx, { id: user.id, email: user.email }, raw);
  });

  invalidatePartsCache();
  revalidatePath("/[locale]/admin/custom-parts", "page");
  revalidatePath("/[locale]/admin/parts", "page");
  return result;
}

const mergeCustomSchema = z.object({
  en: z.string().trim().max(200).nullable().optional(),
  am: z.string().trim().max(200).nullable().optional(),
  targetPartId: z.string().uuid("Select a valid catalogue part"),
});

async function mergeCustomPartImpl(en: string | null, am: string | null, targetPartId: string) {
  const user = await requireCapability("parts.edit");
  const parsed = mergeCustomSchema.parse({ en, am, targetPartId });
  const cleanEn = (parsed.en ?? "").replace(/\s+/g, " ").trim();
  const cleanAm = (parsed.am ?? "").replace(/\s+/g, " ").trim();
  if (!cleanEn && !cleanAm) {
    throw new UserError("Custom part must have an English or Amharic label to merge.");
  }

  const result = await withActor({ id: user.id, email: user.email }, async (tx) => {
    const [target] = await tx
      .select({ id: parts.id, usageCount: parts.usageCount })
      .from(parts)
      .where(eq(parts.id, parsed.targetPartId))
      .limit(1);
    if (!target) throw new UserError("Target catalogue part was not found.");

    const res = await tx.execute<{ linked: number }>(sql`
      /* merge_custom_part */
      WITH updated AS (
        UPDATE report_items ri
        SET part_id = ${parsed.targetPartId}::uuid
        WHERE ri.part_id IS NULL
          AND (${cleanEn} = '' OR coalesce(btrim(ri.names->>'en'), '') = ${cleanEn})
          AND (${cleanAm} = '' OR coalesce(btrim(ri.names->>'am'), '') = ${cleanAm})
        RETURNING 1
      ),
      bump AS (
        UPDATE parts
        SET usage_count = usage_count + (SELECT count(*)::int FROM updated)
        WHERE id = ${parsed.targetPartId}::uuid
      )
      SELECT count(*)::int AS linked FROM updated
    `);

    const linked = Number(res.rows[0]?.linked ?? 0);
    return { linked, targetPartId: parsed.targetPartId };
  });

  invalidatePartsCache();
  revalidatePath("/[locale]/admin/custom-parts", "page");
  revalidatePath("/[locale]/admin/parts", "page");
  return result;
}

// ---- public server actions: expected failures come back as { ok:false, error } ----
export async function upsertPart(...args: Parameters<typeof upsertPartImpl>) {
  return safe(() => upsertPartImpl(...args));
}

export async function setPartActive(...args: Parameters<typeof setPartActiveImpl>) {
  return safe(() => setPartActiveImpl(...args));
}

export async function deletePart(...args: Parameters<typeof deletePartImpl>) {
  return safe(() => deletePartImpl(...args));
}

export async function promoteCustomPart(...args: Parameters<typeof promoteCustomPartImpl>) {
  return safe(() => promoteCustomPartImpl(...args));
}

export async function mergeCustomPart(...args: Parameters<typeof mergeCustomPartImpl>) {
  return safe(() => mergeCustomPartImpl(...args));
}

export async function updateAutoPromoteSettings(
  ...args: Parameters<typeof updateAutoPromoteSettingsImpl>
) {
  return safe(() => updateAutoPromoteSettingsImpl(...args));
}
