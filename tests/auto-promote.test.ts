import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../db/index";
import { exportMockStoreSnapshot, restoreMockStoreSnapshot } from "../db/mock";
import { parts, partTranslations, reportItems } from "../db/schema";
import { autoPromoteSettingsSchema } from "../src/lib/zod";
import { withActor } from "../src/server/audit";
import { listUnmatchedCustomParts } from "../src/server/queries/parts";
import {
  getAutoPromoteSettings,
  maybeAutoPromoteOnItemInsert,
  promoteCustomPartInTx,
  saveAutoPromoteSettingsInTx,
} from "../src/server/parts/autoPromote";

test("autoPromoteSettingsSchema validates bounds and defaults", async () => {
  const baseline = exportMockStoreSnapshot();
  try {
    const initial = await getAutoPromoteSettings();
    assert.equal(initial.enabled, false);
    assert.equal(initial.threshold, 3);

    const valid = autoPromoteSettingsSchema.safeParse({ enabled: true, threshold: "5" });
    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data.enabled, true);
      assert.equal(valid.data.threshold, 5);
    }

    assert.equal(autoPromoteSettingsSchema.safeParse({ enabled: true, threshold: 0 }).success, false);
    assert.equal(autoPromoteSettingsSchema.safeParse({ enabled: true, threshold: 101 }).success, false);
    assert.equal(autoPromoteSettingsSchema.safeParse({ enabled: true, threshold: 2.5 }).success, false);
  } finally {
    restoreMockStoreSnapshot(baseline);
  }
});

test("When disabled, custom parts remain queued until manually promoted and linked across report items", async () => {
  const baseline = exportMockStoreSnapshot();
  try {
    const edited = exportMockStoreSnapshot();
    const admin = edited.users[0]!;
    const reportId = edited.survey_reports[0]!.id;

    // Ensure Auto-promote is disabled
    restoreMockStoreSnapshot(edited);

    await withActor({ id: String(admin.id), email: String(admin.email) }, async (tx) => {
      await saveAutoPromoteSettingsInTx(
        tx,
        { id: String(admin.id), email: String(admin.email) },
        { enabled: false, threshold: 3 },
      );

      for (let i = 1; i <= 4; i++) {
        const [ins] = await tx
          .insert(reportItems)
          .values({
            reportId,
            action: "replace",
            position: 100 + i,
            partId: null,
            names: { en: "Side Marker Lamp", am: "የጎን መብራት" },
            isRecovery: false,
            condition: "new",
            origin: "genuine",
            quantity: 1,
          })
          .returning();

        const auto = await maybeAutoPromoteOnItemInsert(tx, admin.id, ins.names);
        assert.equal(auto.promoted, false);
        assert.equal(auto.partId, null);
      }
    });

    // Should remain in unmatched custom parts review queue with timesUsed = 4
    const unmatchedBefore = await listUnmatchedCustomParts();
    const queued = unmatchedBefore.find((u) => u.en === "Side Marker Lamp");
    assert.ok(queued);
    assert.equal(queued.am, "የጎን መብራት");
    assert.equal(queued.timesUsed, 4);

    // Manual one-click promote promotes part, translations, and links all 4 existing report_items
    const promoted = await withActor({ id: admin.id, email: admin.email }, async (tx) => {
      return promoteCustomPartInTx(tx, admin.id, "Side Marker Lamp", "የጎን መብራት", {
        mode: "manual",
      });
    });
    assert.equal(promoted.linked, 4);

    const [masterPart] = await db
      .select()
      .from(parts)
      .where(eq(parts.id, promoted.id))
      .limit(1);
    assert.ok(masterPart);
    assert.equal(masterPart.source, "promoted_custom");
    assert.equal(masterPart.usageCount, 4);

    const trs = await db
      .select()
      .from(partTranslations)
      .where(eq(partTranslations.partId, promoted.id));
    assert.equal(trs.find((t) => t.lang === "en")?.name, "Side Marker Lamp");
    assert.equal(trs.find((t) => t.lang === "am")?.name, "የጎን መብራት");

    const unmatchedAfter = await listUnmatchedCustomParts();
    assert.equal(
      unmatchedAfter.some((u) => u.en === "Side Marker Lamp"),
      false,
    );
  } finally {
    restoreMockStoreSnapshot(baseline);
  }
});

test("When enabled, manual parts auto-promote upon reaching configured usage threshold", async () => {
  const baseline = exportMockStoreSnapshot();
  try {
    const edited = exportMockStoreSnapshot();
    const admin = edited.users[0]!;
    const reportId = edited.survey_reports[0]!.id;
    restoreMockStoreSnapshot(edited);

    await withActor({ id: String(admin.id), email: String(admin.email) }, async (tx) => {
      await saveAutoPromoteSettingsInTx(
        tx,
        { id: String(admin.id), email: String(admin.email) },
        { enabled: true, threshold: 3 },
      );

      // Use 1 and Use 2 should stay in custom review queue
      for (let i = 1; i <= 2; i++) {
        const [ins] = await tx
          .insert(reportItems)
          .values({
            reportId,
            action: "replace",
            position: 200 + i,
            partId: null,
            names: { en: "Fog Light Bezel", am: "የጭጋግ መብራት ፍሬም" },
            isRecovery: false,
            condition: "new",
            origin: "local",
            quantity: 1,
          })
          .returning();

        const auto = await maybeAutoPromoteOnItemInsert(tx, admin.id, ins.names);
        assert.equal(auto.promoted, false);
        assert.equal(auto.partId, null);
      }
    });

    const queuedAtTwo = await listUnmatchedCustomParts();
    const entry = queuedAtTwo.find((u) => u.en === "Fog Light Bezel");
    assert.ok(entry);
    assert.equal(entry.timesUsed, 2);

    // Use 3 reaches threshold = 3 and triggers automatic promotion + linking
    let promotedPartId: string | null = null;
    await withActor({ id: admin.id, email: admin.email }, async (tx) => {
      const [ins] = await tx
        .insert(reportItems)
        .values({
          reportId,
          action: "replace",
          position: 203,
          partId: null,
          names: { en: "Fog Light Bezel", am: "የጭጋግ መብራት ፍሬም" },
          isRecovery: false,
          condition: "new",
          origin: "local",
          quantity: 1,
        })
        .returning();

      const auto = await maybeAutoPromoteOnItemInsert(tx, admin.id, ins.names);
      assert.equal(auto.promoted, true);
      assert.ok(auto.partId);
      promotedPartId = auto.partId;
    });

    assert.ok(promotedPartId);
    const [masterPart] = await db
      .select()
      .from(parts)
      .where(eq(parts.id, promotedPartId))
      .limit(1);
    assert.ok(masterPart);
    assert.equal(masterPart.source, "promoted_custom");
    assert.equal(masterPart.usageCount, 3);

    // All 3 report items must now be linked
    const linkedItems = await db
      .select()
      .from(reportItems)
      .where(eq(reportItems.partId, promotedPartId));
    assert.equal(linkedItems.length, 3);

    const queuedAfter = await listUnmatchedCustomParts();
    assert.equal(
      queuedAfter.some((u) => u.en === "Fog Light Bezel"),
      false,
    );
  } finally {
    restoreMockStoreSnapshot(baseline);
  }
});

test("Toggling Auto-promote ON immediately promotes qualifying queued parts while keeping below-threshold parts queued", async () => {
  const baseline = exportMockStoreSnapshot();
  try {
    const edited = exportMockStoreSnapshot();
    const admin = edited.users[0]!;
    const reportId = edited.survey_reports[0]!.id;

    // Seed 3 uses of "Roof Drip Molding" and 2 uses of "Wiper Arm Cap" while disabled
    for (let i = 1; i <= 3; i++) {
      edited.report_items.push({
        id: `aaaaaaaa-0000-4000-8000-00000000000${i}`,
        reportId,
        action: "replace",
        position: 300 + i,
        partId: null,
        names: { en: "Roof Drip Molding", am: "የጣሪያ ዝናብ መከላከያ" },
        isRecovery: false,
        condition: "new",
        origin: "genuine",
        quantity: 1,
        remark: null,
        createdAt: new Date().toISOString(),
      });
    }
    for (let i = 1; i <= 2; i++) {
      edited.report_items.push({
        id: `bbbbbbbb-0000-4000-8000-00000000000${i}`,
        reportId,
        action: "repair",
        position: 310 + i,
        partId: null,
        names: { en: "Wiper Arm Cap", am: "የዋይፐር ክዳን" },
        isRecovery: false,
        condition: null,
        origin: null,
        quantity: 1,
        remark: null,
        createdAt: new Date().toISOString(),
      });
    }

    restoreMockStoreSnapshot(edited);

    // Toggle Auto-promote ON with threshold = 3
    const saveResult = await withActor(
      { id: String(admin.id), email: String(admin.email) },
      async (tx) => {
        return saveAutoPromoteSettingsInTx(
          tx,
          { id: String(admin.id), email: String(admin.email) },
          { enabled: true, threshold: 3 },
        );
      },
    );

    assert.equal(saveResult.settings.enabled, true);
    assert.equal(saveResult.settings.threshold, 3);
    assert.equal(saveResult.autoPromotedCount, 1);
    assert.equal(saveResult.linkedItemsCount, 3);

    const persisted = await getAutoPromoteSettings();
    assert.equal(persisted.enabled, true);
    assert.equal(persisted.threshold, 3);

    const remainingQueue = await listUnmatchedCustomParts();
    assert.equal(
      remainingQueue.some((u) => u.en === "Roof Drip Molding"),
      false,
    );
    const belowThreshold = remainingQueue.find((u) => u.en === "Wiper Arm Cap");
    assert.ok(belowThreshold);
    assert.equal(belowThreshold.timesUsed, 2);

    // Lowering threshold to 2 while enabled immediately promotes "Wiper Arm Cap"
    const lowerResult = await withActor(
      { id: String(admin.id), email: String(admin.email) },
      async (tx) => {
        return saveAutoPromoteSettingsInTx(
          tx,
          { id: String(admin.id), email: String(admin.email) },
          { enabled: true, threshold: 2 },
        );
      },
    );
    assert.equal(lowerResult.autoPromotedCount, 1);
    assert.equal(lowerResult.linkedItemsCount, 2);

    const emptyAfterLower = await listUnmatchedCustomParts();
    assert.equal(
      emptyAfterLower.some((u) => u.en === "Wiper Arm Cap"),
      false,
    );
  } finally {
    restoreMockStoreSnapshot(baseline);
  }
});
