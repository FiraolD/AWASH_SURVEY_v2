import assert from "node:assert/strict";
import test from "node:test";
import { sql } from "drizzle-orm";
import { db } from "../db/index";
import {
  exportMockStoreSnapshot,
  restoreMockStoreSnapshot,
} from "../db/mock";
import { isAllowedWebhookUrl } from "../src/lib/system/errorLog";
import {
  buildReportVerifyUrl,
  generateQrDataUrl,
  signReportVerificationPayload,
  verifyReportSignature,
} from "../src/lib/security/reportVerification";
import { getSupervisorBranchRestriction } from "../src/lib/permissions";
import { listBranchesAdmin } from "../src/server/queries/branches";
import {
  findDuplicateVehicleReports,
  getSurveySlaStats,
  type ExportResult,
} from "../src/server/queries/reports";
import { createExportJob, getExportJobForUser } from "../src/server/export/jobQueue";
import { draftHeaderSchema } from "../src/lib/zod";

test("isAllowedWebhookUrl blocks internal/loopback hosts and allows public HTTPS URLs", () => {
  assert.equal(isAllowedWebhookUrl("https://hooks.example.com/awash"), true);
  assert.equal(isAllowedWebhookUrl("http://alerts.awash-ops.org/hook"), true);

  assert.equal(isAllowedWebhookUrl("http://localhost:3099/hook"), false);
  assert.equal(isAllowedWebhookUrl("http://127.0.0.1:8080/hook"), false);
  assert.equal(isAllowedWebhookUrl("http://[::1]:8080/hook"), false);
  assert.equal(isAllowedWebhookUrl("http://169.254.169.254/latest/meta-data"), false);
  assert.equal(isAllowedWebhookUrl("http://10.0.1.5/internal"), false);
  assert.equal(isAllowedWebhookUrl("http://192.168.1.20/hook"), false);
  assert.equal(isAllowedWebhookUrl("http://172.16.0.10/hook"), false);
  assert.equal(isAllowedWebhookUrl("https://db.corp.internal/hook"), false);
  assert.equal(isAllowedWebhookUrl("https://printer.local/hook"), false);
  assert.equal(isAllowedWebhookUrl("ftp://hooks.example.com/file"), false);
  assert.equal(isAllowedWebhookUrl("not-a-url"), false);
});

test("Report HMAC verification signs cleanly, rejects tampering, and produces QR PNG", async () => {
  const payload = {
    id: "11111111-1111-4111-8111-111111111111",
    reportNo: "HQ-2026-0042",
    revisionNo: 2,
    finalizedAt: "2026-07-01T12:30:00.000Z",
  };

  const sig = signReportVerificationPayload(payload);
  assert.match(sig, /^[a-f0-9]{24}$/);
  assert.equal(verifyReportSignature(payload, sig), true);

  // Tampering with any signed attribute must invalidate signature
  assert.equal(
    verifyReportSignature({ ...payload, reportNo: "HQ-2026-0043" }, sig),
    false,
  );
  assert.equal(
    verifyReportSignature({ ...payload, revisionNo: 3 }, sig),
    false,
  );
  assert.equal(
    verifyReportSignature({ ...payload, id: "22222222-2222-4222-8222-222222222222" }, sig),
    false,
  );
  assert.equal(verifyReportSignature(payload, "000000000000000000000000"), false);
  assert.equal(verifyReportSignature(payload, "bad"), false);

  const verifyUrl = buildReportVerifyUrl({
    origin: "https://survey.awash.example",
    locale: "en",
    id: payload.id,
    sig,
  });
  assert.ok(verifyUrl.startsWith("https://survey.awash.example/en/verify?id="));

  const qr = await generateQrDataUrl(verifyUrl);
  assert.ok(qr.startsWith("data:image/png;base64,"));
});

test("getSupervisorBranchRestriction scopes branch-restricted supervisors only", () => {
  assert.equal(
    getSupervisorBranchRestriction({ role: "supervisor", branchId: 3, branchScope: "branch" }),
    3,
  );
  assert.equal(
    getSupervisorBranchRestriction({ role: "supervisor", branchId: 3, branchScope: "all" }),
    undefined,
  );
  assert.equal(
    getSupervisorBranchRestriction({ role: "admin", branchId: 3, branchScope: "branch" }),
    undefined,
  );
  assert.equal(
    getSupervisorBranchRestriction({ role: "surveyor", branchId: 3, branchScope: "branch" }),
    undefined,
  );
});

test("draftHeaderSchema validates optional expectedVersion integer", () => {
  const ok = draftHeaderSchema.safeParse({ printLang: "en", expectedVersion: 4 });
  assert.equal(ok.success, true);
  if (ok.success) assert.equal(ok.data.expectedVersion, 4);

  const bad = draftHeaderSchema.safeParse({ printLang: "en", expectedVersion: 0 });
  assert.equal(bad.success, false);
});

test("listBranchesAdmin, duplicate checks, SLA stats, and custom part merge work cleanly", async () => {
  const baseline = exportMockStoreSnapshot();
  try {
    const edited = exportMockStoreSnapshot();
    const surveyor = edited.users[0]!;
    const branchId = edited.branches[0]!.id;
    const partId = edited.parts[0]!.id;

    const r1Id = "88888888-0000-4000-8000-000000000001";
    const r2Id = "88888888-0000-4000-8000-000000000002";
    const createdAt = new Date(Date.now() - 4 * 3_600_000).toISOString();
    const finalizedAt = new Date().toISOString();

    edited.survey_reports.push(
      {
        id: r1Id,
        reportNo: "HQ-2026-8801",
        claimRef: "CLM-DUP-8801",
        status: "finalized",
        branchId,
        surveyorId: surveyor.id,
        coverage: "comprehensive",
        reportDate: new Date().toISOString().slice(0, 10),
        vehicleType: "Automobile",
        plateNo: "AA-2-D8801",
        manufactureYear: 2022,
        engineNo: null,
        chassisNo: "CHS-DUP-8801",
        model: "Toyota RAV4",
        printLang: "en",
        remarks: null,
        revisionOf: null,
        revisionNo: 1,
        version: 2,
        finalizedAt,
        finalizedBy: surveyor.id,
        voidReason: null,
        createdAt,
        updatedAt: finalizedAt,
      },
      {
        id: r2Id,
        reportNo: null,
        claimRef: "CLM-DUP-8801",
        status: "void",
        branchId,
        surveyorId: surveyor.id,
        coverage: "comprehensive",
        reportDate: new Date().toISOString().slice(0, 10),
        vehicleType: "Automobile",
        plateNo: "AA-2-D8801",
        manufactureYear: 2022,
        engineNo: null,
        chassisNo: "CHS-DUP-8801",
        model: "Toyota RAV4",
        printLang: "en",
        remarks: null,
        revisionOf: null,
        revisionNo: 0,
        version: 1,
        finalizedAt: null,
        finalizedBy: null,
        voidReason: "Duplicate",
        createdAt,
        updatedAt: createdAt,
      },
    );

    edited.report_items.push({
      id: "99999999-0000-4000-8000-000000000001",
      reportId: r1Id,
      action: "replace",
      position: 1,
      partId: null,
      names: { en: "Left Mirror Cover", am: "የግራ መስታወት ክዳን" },
      isRecovery: false,
      condition: "new",
      origin: "genuine",
      quantity: 2,
      remark: null,
      createdAt,
    });

    restoreMockStoreSnapshot(edited);

    const adminBranches = await listBranchesAdmin();
    assert.ok(adminBranches.length >= 1);
    const hq = adminBranches.find((b) => b.id === branchId);
    assert.ok(hq);
    assert.ok(hq.reportCount >= 2);
    assert.ok(hq.userCount >= 1);

    // Duplicate lookup excludes void reports and the queried report itself
    const dups = await findDuplicateVehicleReports({
      excludeReportId: "88888888-0000-4000-8000-000000000099",
      plateNo: "aa-2-d8801",
    });
    assert.equal(dups.length, 1);
    assert.equal(dups[0]?.id, r1Id);

    const selfExcluded = await findDuplicateVehicleReports({
      excludeReportId: r1Id,
      plateNo: "AA-2-D8801",
    });
    assert.equal(selfExcluded.length, 0);

    // SLA KPIs
    const sla = await getSurveySlaStats();
    assert.ok(sla.finalizedCount >= 1);
    assert.ok(sla.avgTurnaroundHours >= 0);
    assert.ok(sla.reopenRatePct > 0);
    assert.ok(sla.topParts.some((p) => p.nameEn === "Left Mirror Cover"));

    // Custom part merge SQL handler
    const mergeRes = await db.execute<{ linked: number }>(sql`
      /* merge_custom_part */
      SELECT ${partId}::uuid, ${"Left Mirror Cover"}::text, ${"የግራ መስታወት ክዳን"}::text
    `);
    assert.equal(Number(mergeRes.rows[0]?.linked ?? 0), 1);
  } finally {
    restoreMockStoreSnapshot(baseline);
  }
});

test("Export job queue marks stale running jobs as failed after timeout", async () => {
  const emptyResult: ExportResult = {
    rows: [],
    salvageItems: [],
    summary: {
      totalReports: 0,
      totalReplaceItems: 0,
      totalRepairItems: 0,
      totalSalvageItems: 0,
      newPartsCount: 0,
      usedPartsCount: 0,
      genuinePartsCount: 0,
      localPartsCount: 0,
      reportsWithSalvage: 0,
      comprehensiveCount: 0,
      thirdPartyCount: 0,
      uniqueBranches: 0,
      uniqueSurveyors: 0,
      branchBreakdown: [],
      surveyorBreakdown: [],
    },
  };

  const job = await createExportJob({
    userId: "00000000-0000-4000-8000-000000000001",
    format: "xlsx",
    filename: "stale-test.xlsx",
    data: emptyResult,
    filters: { exportType: "consolidated" },
    meta: {
      locale: "en",
      exportedBy: "System Admin",
      exportedAt: "2026-06-01 10:00 UTC",
      exportedDate: "01/06/2026",
      exportedTime: "10:00:00 AM",
      filterLabels: [],
    },
  });

  // Wait for initial tick and simulate a stale stuck running job (> 5 min old)
  await new Promise((r) => setTimeout(r, 30));
  job.status = "running";
  job.createdAt = Date.now() - 6 * 60 * 1000;

  const resolved = await getExportJobForUser(job.id, job.userId);
  assert.ok(resolved);
  assert.equal(resolved.status, "failed");
  assert.match(resolved.error ?? "", /timed out/i);
});
