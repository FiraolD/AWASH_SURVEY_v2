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
import type { ExportResult } from "../src/server/queries/reports";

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
