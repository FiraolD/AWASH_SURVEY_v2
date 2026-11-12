"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { partTranslations, parts } from "~db/schema";
import { withActor } from "@/server/audit";
import { z } from "zod";
import { requireCapability } from "@/server/permissions";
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

  revalidatePath("/[locale]/admin/parts", "page");
  return result;
}

async function setPartActiveImpl(id: string, active: boolean) {
  const user = await requireCapability("parts.edit");

  await withActor({ id: user.id, email: user.email }, async (tx) => {
    await tx.update(parts).set({ isActive: active }).where(eq(parts.id, id));
  });

  revalidatePath("/[locale]/admin/parts", "page");
  return { ok: true as const };
}

async function deletePartImpl(id: string) {
  const user = await requireCapability("parts.edit");

  await withActor({ id: user.id, email: user.email }, async (tx) => {
    await tx.update(parts).set({ isActive: false }).where(eq(parts.id, id));
  });

  revalidatePath("/[locale]/admin/parts", "page");
  return { ok: true as const };
}

async function promoteCustomPartImpl(en: string, am: string) {
  const user = await requireCapability("parts.edit");
  en = (en ?? "").replace(/\s+/g, " ").trim();
  am = (am ?? "").replace(/\s+/g, " ").trim();
  if (!en || !am) throw new UserError("Please provide both the English and the Amharic name.");

  const result = await withActor({ id: user.id, email: user.email }, async (tx) => {
    const dup = await tx.execute<{ part_id: string }>(
      sql`select part_id from part_translations where name_norm = fold_text(${en}) or name_norm = fold_text(${am}) limit 1`,
    );
    if (dup.rows.length) throw new UserError("A part with this name already exists in the catalogue.");

    const [p] = await tx
      .insert(parts)
      .values({ source: "promoted_custom", createdBy: user.id })
      .returning({ id: parts.id });

    await tx.insert(partTranslations).values([
      { partId: p.id, lang: "en", name: en },
      { partId: p.id, lang: "am", name: am },
    ]);

    return { id: p.id };
  });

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
