import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import {
  clearErrorLogs,
  getErrorLogs,
  getErrorLogSummary,
  recordErrorLog,
} from "../src/lib/system/errorLog";
import { AwashBackupSchema } from "../src/lib/system/types";
import { EXPORT_LIMITS, getExportMaxForFormat } from "../src/lib/export/limits";
import { buildFinalizedReportsWorkbook } from "../src/lib/export/reportsExcel";
import { extractClientIp } from "../src/lib/http/client-ip";
import { inspectSql, splitSqlStatements } from "../src/server/sql-guard";
import { createExportJob, getExportJobForUser } from "../src/server/export/jobQueue";
import type { ExportResult } from "../src/server/queries/reports";
import {
  exportMockStoreSnapshot,
  restoreMockStoreSnapshot,
} from "../db/mock";
import { listUnmatchedCustomParts } from "../src/server/queries/parts";

test("Error log buffer records, filters, summarizes, and clears entries", () => {
  clearErrorLogs();

  recordErrorLog({
    level: "error",
    source: "api-test",
    message: "Database connection timeout",
    route: "/api/reports",
    userEmail: "surveyor@awash.example",
  });
  recordErrorLog({
    level: "warn",
    source: "auth-throttle",
    message: "Multiple failed logins for user",
    route: "/login",
  });

  const summary = getErrorLogSummary();
  assert.equal(summary.total, 2);
  assert.equal(summary.errorCount, 1);
  assert.equal(summary.warnCount, 1);
  assert.ok(summary.latestAt);

  const onlyWarns = getErrorLogs({ level: "warn" });
  assert.equal(onlyWarns.length, 1);
  assert.equal(onlyWarns[0]?.source, "auth-throttle");

  const searchHits = getErrorLogs({ q: "timeout" });
  assert.equal(searchHits.length, 1);
  assert.equal(searchHits[0]?.route, "/api/reports");

  const cleared = clearErrorLogs();
  assert.equal(cleared, 2);
  assert.equal(getErrorLogSummary().total, 0);
});

test("AwashBackupSchema validates structured backup payloads and rejects malformed inputs", () => {
  const validPayload = {
    format: "awash-survey-backup",
    version: 1,
    createdAt: "2026-06-01T10:00:00.000Z",
    sourceMode: "mock",
    tables: {
      languages: [{ code: "en", name: "English", nativeName: "English" }],
      branches: [{ id: 1, code: "HQ", names: { en: "Head Office" } }],
      users: [],
      parts: [],
      part_translations: [],
      report_counters: [],
      survey_reports: [],
      report_items: [],
      audit_log: [],
    },
  };

  assert.equal(AwashBackupSchema.safeParse(validPayload).success, true);

  const wrongFormat = { ...validPayload, format: "other-format" };
  assert.equal(AwashBackupSchema.safeParse(wrongFormat).success, false);

  const missingTables = {
    format: "awash-survey-backup",
    version: 1,
    createdAt: "2026-06-01T10:00:00.000Z",
    tables: { languages: [] },
  };
  assert.equal(AwashBackupSchema.safeParse(missingTables).success, false);
});

test("Export limits and SheetJS Excel generation enforce bounds cleanly", () => {
  assert.equal(getExportMaxForFormat("pdf"), EXPORT_LIMITS.MAX_PDF_REPORTS);
  assert.equal(getExportMaxForFormat("xlsx"), EXPORT_LIMITS.MAX_XLSX_REPORTS);
  assert.ok(EXPORT_LIMITS.MAX_XLSX_REPORTS > EXPORT_LIMITS.MAX_PDF_REPORTS);

  const sampleData: ExportResult = {
    rows: [
      {
        id: "10000000-0000-4000-8000-000000000001",
        reportNo: "HQ-2026-0001",
        reportDate: "2026-06-01",
        finalizedAt: "2026-06-01T08:00:00.000Z",
        claimRef: "CLM-2026-0142",
        coverage: "comprehensive",
        branchId: 1,
        branchCode: "HQ",
        branchNameEn: "Head Office",
        branchNameAm: "ዋና መሥሪያ ቤት",
        surveyorId: "00000000-0000-4000-8000-000000000001",
        surveyorName: "System Admin",
        surveyorPhone: null,
        plateNo: "AA-2-B12345",
        chassisNo: "JTMHV05J804123456",
        engineNo: "2TR-849201",
        vehicleType: "Automobile",
        model: "Toyota Corolla",
        manufactureYear: 2021,
        printLang: "en",
        remarks: null,
        replaceCount: 1,
        repairCount: 0,
        salvageCount: 1,
        totalItemsCount: 1,
        items: [],
      },
    ],
    salvageItems: [
      {
        id: "20000000-0000-4000-8000-000000000001",
        reportId: "10000000-0000-4000-8000-000000000001",
        reportNo: "HQ-2026-0001",
        reportDate: "2026-06-01",
        finalizedAt: "2026-06-01T08:00:00.000Z",
        claimRef: "CLM-2026-0142",
        coverage: "comprehensive",
        branchCode: "HQ",
        branchNameEn: "Head Office",
        branchNameAm: "ዋና መሥሪያ ቤት",
        surveyorId: "00000000-0000-4000-8000-000000000001",
        surveyorName: "System Admin",
        surveyorPhone: null,
        plateNo: "AA-2-B12345",
        chassisNo: "JTMHV05J804123456",
        engineNo: "2TR-849201",
        vehicleType: "Automobile",
        model: "Toyota Corolla",
        manufactureYear: 2021,
        position: 1,
        partNameEn: "Front bumper",
        partNameAm: "የፊት ፓራውልት",
        condition: "new",
        origin: "genuine",
        quantity: 1,
        remark: null,
      },
    ],
    summary: {
      totalReports: 1,
      totalReplaceItems: 1,
      totalRepairItems: 0,
      totalSalvageItems: 1,
      newPartsCount: 1,
      usedPartsCount: 0,
      genuinePartsCount: 1,
      localPartsCount: 0,
      reportsWithSalvage: 1,
      comprehensiveCount: 1,
      thirdPartyCount: 0,
      uniqueBranches: 1,
      uniqueSurveyors: 1,
      branchBreakdown: [
        {
          key: "HQ",
          labelEn: "HQ — Head Office",
          labelAm: "HQ — ዋና መሥሪያ ቤት",
          reports: 1,
          replaceItems: 1,
          repairItems: 0,
          salvageItems: 1,
        },
      ],
      surveyorBreakdown: [
        {
          key: "00000000-0000-4000-8000-000000000001",
          labelEn: "System Admin",
          labelAm: "System Admin",
          reports: 1,
          replaceItems: 1,
          repairItems: 0,
          salvageItems: 1,
        },
      ],
    },
  };

  const bytes = buildFinalizedReportsWorkbook(
    sampleData,
    { exportType: "consolidated" },
    {
      locale: "en",
      exportedBy: "System Admin",
      exportedAt: "2026-06-01 10:00 UTC",
      exportedDate: "01/06/2026",
      exportedTime: "10:00:00 AM",
      filterLabels: [],
    },
  );

  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.byteLength > 1000);

  const wb = XLSX.read(bytes, { type: "array" });
  assert.deepEqual(wb.SheetNames, [
    "Finalized Reports",
    "Salvage Items",
    "Summary & Analytics",
  ]);
});

test("SQL tokenizer blocks multi-statement breakouts, mutations, and hazardous functions", () => {
  // Single safe read-only query with semicolons inside string literal
  const safe = inspectSql("SELECT ';' AS sep, count(*) FROM survey_reports;");
  assert.equal(safe.hasMultipleStatements, false);
  assert.equal(safe.readOnlyViolation, null);
  assert.equal(safe.statements.length, 1);

  // Multi-statement transaction breakout attempt
  const breakout = inspectSql("SELECT 1; COMMIT; DROP TABLE users;");
  assert.equal(breakout.hasMultipleStatements, true);
  assert.ok(breakout.readOnlyViolation);

  // Comment-obfuscated DDL / write CTE / hazardous calls / row locking
  assert.ok(inspectSql("/* leading comment */ DR/**/OP TABLE users").readOnlyViolation);
  assert.ok(inspectSql("WITH gone AS (DELETE FROM users RETURNING id) SELECT * FROM gone").readOnlyViolation);
  assert.ok(inspectSql("SELECT pg_sleep(30)").readOnlyViolation);
  assert.ok(inspectSql("SELECT pg_read_file('/etc/passwd')").readOnlyViolation);
  assert.ok(inspectSql("SELECT * FROM users FOR UPDATE").readOnlyViolation);

  // Semicolon inside dollar quotes should stay one statement
  const dollar = splitSqlStatements("SELECT $tag$hello;world$tag$ AS v;");
  assert.equal(dollar.length, 1);

  // Unfiltered DELETE flagged
  const delAll = inspectSql("DELETE FROM audit_log");
  assert.equal(delAll.destructive, true);
  assert.equal(delAll.deleteAll, true);
});

test("extractClientIp ignores proxy headers unless TRUST_PROXY_HEADERS is enabled", () => {
  const headers = new Headers({
    "x-forwarded-for": "203.0.113.42, 10.0.0.5",
    "x-real-ip": "198.51.100.8",
  });

  assert.equal(extractClientIp(headers, false), "");
  assert.equal(extractClientIp(headers, true), "203.0.113.42");

  const spoofedHeaders = new Headers({
    "x-forwarded-for": "invalid ip with spaces",
    "x-real-ip": "198.51.100.8",
  });
  assert.equal(extractClientIp(spoofedHeaders, true), "198.51.100.8");
});

test("Async export job queue isolates jobs by user and completes Excel export", async () => {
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
    filename: "test-export.xlsx",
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

  // Other user cannot access the job
  const otherUserJob = await getExportJobForUser(
    job.id,
    "00000000-0000-4000-8000-000000000099",
  );
  assert.equal(otherUserJob, null);

  // Poll briefly until ready
  let resolved = await getExportJobForUser(job.id, job.userId);
  for (let i = 0; i < 20 && resolved && (resolved.status === "queued" || resolved.status === "running"); i++) {
    await new Promise((r) => setTimeout(r, 25));
    resolved = await getExportJobForUser(job.id, job.userId);
  }
  assert.ok(resolved);
  assert.equal(resolved.status, "ready");
  assert.ok(resolved.bytes && resolved.bytes.byteLength > 1000);
});

test("listUnmatchedCustomParts returns surveyorName and dateAdded for custom items", async () => {
  const baseline = exportMockStoreSnapshot();
  try {
    const edited = exportMockStoreSnapshot();
    const surveyor = edited.users[0]!;
    const reportId = "77777777-0000-4000-8000-000000000077";
    const addedAt = "2026-06-15T09:30:00.000Z";

    edited.survey_reports.push({
      id: reportId,
      reportNo: "HQ-2026-7777",
      claimRef: "CLM-CUSTOM-77",
      status: "draft",
      branchId: edited.branches[0]!.id,
      surveyorId: surveyor.id,
      coverage: "comprehensive",
      reportDate: "2026-06-15",
      vehicleType: "Automobile",
      plateNo: "AA-2-C77777",
      manufactureYear: 2023,
      engineNo: "ENG-77",
      chassisNo: "CHS-CUSTOM-7777",
      model: "Toyota Yaris",
      printLang: "en",
      remarks: null,
      revisionOf: null,
      revisionNo: 1,
      finalizedAt: null,
      finalizedBy: null,
      voidReason: null,
      createdAt: addedAt,
      updatedAt: addedAt,
    });

    edited.report_items.push({
      id: "66666666-0000-4000-8000-000000000066",
      reportId,
      itemType: "replace",
      position: 1,
      partId: null,
      names: { en: "Custom Headlamp Trim", am: "ልዩ የፊት መብራት" },
      condition: "new",
      origin: "genuine",
      quantity: 1,
      remark: null,
      createdAt: addedAt,
    });

    restoreMockStoreSnapshot(edited);
    const rows = await listUnmatchedCustomParts();
    const match = rows.find((r) => r.en === "Custom Headlamp Trim");

    assert.ok(match);
    assert.equal(match.am, "ልዩ የፊት መብራት");
    assert.equal(match.surveyorName, surveyor.fullName);
    assert.equal(match.dateAdded, addedAt);
    assert.equal(match.timesUsed, 1);
  } finally {
    restoreMockStoreSnapshot(baseline);
  }
});
