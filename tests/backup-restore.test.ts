import assert from "node:assert/strict";
import test from "node:test";
import {
  exportMockStoreSnapshot,
  restoreMockStoreSnapshot,
} from "../db/mock";

test("Backup and restore snapshot roundtrip preserves reports, items, branches, users, and revisions", () => {
  const baseline = exportMockStoreSnapshot();
  assert.ok(baseline.branches.length > 0);
  assert.ok(baseline.survey_reports.length > 0);
  assert.ok(baseline.users.length > 0);

  // Clone baseline and inject a revision snapshot + report mutation
  const editedSnapshot = exportMockStoreSnapshot();
  editedSnapshot.survey_reports.push({
    id: "99999999-0000-4000-8000-000000000099",
    reportNo: "HQ-2026-9999",
    claimRef: "CLM-TEST-99",
    status: "finalized",
    branchId: 1,
    surveyorId: editedSnapshot.users[0]!.id,
    coverage: "comprehensive",
    reportDate: "2026-06-01",
    vehicleType: "SUV",
    plateNo: "AA-2-T99999",
    manufactureYear: 2024,
    engineNo: "ENG-99",
    chassisNo: "CHS-TEST-9999",
    model: "Fortuner",
    printLang: "en",
    remarks: null,
    revisionOf: "99999999-0000-4000-8000-000000000099",
    revisionNo: 2,
    finalizedAt: new Date().toISOString(),
    finalizedBy: editedSnapshot.users[0]!.id,
    voidReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  editedSnapshot.report_revisions = [
    {
      id: "88888888-0000-4000-8000-000000000088",
      reportId: "99999999-0000-4000-8000-000000000099",
      revisionNo: 1,
      reportNo: "HQ-2026-9999",
      reason: "Corrected bumper origin",
      reopenedBy: editedSnapshot.users[0]!.id,
      reopenedAt: new Date().toISOString(),
      snapshot: { itemCounts: { replace: 1, repair: 0, salvage: 1 } },
    },
  ];

  restoreMockStoreSnapshot(editedSnapshot);
  const afterEdited = exportMockStoreSnapshot();
  assert.equal(
    afterEdited.survey_reports.length,
    baseline.survey_reports.length + 1,
  );
  assert.equal(afterEdited.report_revisions?.length, 1);
  assert.equal(
    afterEdited.report_revisions?.[0]?.reason,
    "Corrected bumper origin",
  );

  // Restore original baseline snapshot
  restoreMockStoreSnapshot(baseline);
  const restoredBaseline = exportMockStoreSnapshot();
  assert.equal(
    restoredBaseline.survey_reports.length,
    baseline.survey_reports.length,
  );
  assert.equal(restoredBaseline.branches.length, baseline.branches.length);
  assert.equal(restoredBaseline.parts.length, baseline.parts.length);
});
