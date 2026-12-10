import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { db } from "../db/index";
import {
  exportMockStoreSnapshot,
  restoreMockStoreSnapshot,
} from "../db/mock";
import { surveyReports } from "../db/schema";
import {
  getMonthlyBranchReportStats,
  getReport,
  getSurveySlaStats,
  invalidateDashboardStatsCache,
  listFinalizedReportsForExport,
  listReportsPaged,
} from "../src/server/queries/reports";
import {
  invalidatePartsCache,
  listPartsPaged,
} from "../src/server/queries/parts";
import { listUsersPaged } from "../src/server/queries/users";
import { listAuditEntries } from "../src/server/queries/audit";

test("next.config.mjs serves /_next/static/* as immutable without being overridden by /_next/:path*", async () => {
  const mod = await import("../next.config.mjs");
  const config = mod.default;
  const rules = (await config.headers?.()) ?? [];

  const staticRule = rules.find((r: any) => r.source === "/_next/static/:path*");
  assert.ok(staticRule, "Missing /_next/static/:path* header rule");
  assert.ok(
    staticRule.headers.some(
      (h: any) =>
        h.key === "Cache-Control" && String(h.value).includes("immutable"),
    ),
    "/_next/static/:path* must send immutable Cache-Control",
  );

  const broadCatchAll = rules.find((r: any) => r.source === "/_next/:path*");
  assert.equal(
    broadCatchAll,
    undefined,
    "Broad /_next/:path* no-cache rule would override /_next/static/:path*",
  );

  const dataRule = rules.find((r: any) => r.source === "/_next/data/:path*");
  assert.ok(dataRule, "Expected /_next/data/:path* no-cache rule");
});

test("0012_performance_indexes.sql uses valid non-concurrent transactional indexes", () => {
  const sqlText = readFileSync(
    join(process.cwd(), "db", "migrations", "0012_performance_indexes.sql"),
    "utf8",
  );
  assert.match(sqlText, /\bBEGIN;/);
  assert.match(sqlText, /\bCOMMIT;/);
  assert.equal(
    /\bCONCURRENTLY\b/i.test(sqlText),
    false,
    "CREATE INDEX CONCURRENTLY cannot run inside BEGIN..COMMIT",
  );
  for (const idxName of [
    "part_translations_name_norm_idx",
    "parts_active_usage_idx",
    "reports_status_created_idx",
    "reports_branch_status_date_idx",
    "reports_surveyor_created_idx",
    "report_items_unmatched_idx",
    "audit_log_at_desc_idx",
  ]) {
    assert.ok(
      sqlText.includes(`CREATE INDEX IF NOT EXISTS ${idxName}`),
      `Missing index ${idxName}`,
    );
  }
});

test("getMonthlyBranchReportStats aggregates currentMonth and allTime accurately and invalidates on write", async () => {
  const snap = exportMockStoreSnapshot();
  invalidateDashboardStatsCache();

  try {
    const baseline = await getMonthlyBranchReportStats();
    assert.ok(baseline.allTime.totalReports >= baseline.currentMonth.totalReports);
    assert.equal(
      baseline.currentMonth.finalizedCount +
        baseline.currentMonth.draftCount +
        baseline.currentMonth.voidCount,
      baseline.currentMonth.totalReports,
    );

    // Cached repeat call returns same snapshot immediately
    const cached = await getMonthlyBranchReportStats();
    assert.equal(cached.allTime.totalReports, baseline.allTime.totalReports);

    // Insert a report in the current month and invalidate cache
    const today = new Date().toISOString().slice(0, 10);
    await db.insert(surveyReports).values({
      branchId: 1,
      surveyorId: "00000000-0000-4000-8000-000000000001",
      status: "draft",
      reportDate: today,
    });
    invalidateDashboardStatsCache();

    const updated = await getMonthlyBranchReportStats();
    assert.equal(updated.allTime.totalReports, baseline.allTime.totalReports + 1);
    assert.equal(
      updated.currentMonth.totalReports,
      baseline.currentMonth.totalReports + 1,
    );
    assert.equal(updated.currentMonth.draftCount, baseline.currentMonth.draftCount + 1);

    const sla = await getSurveySlaStats();
    assert.equal(sla.totalReports, updated.allTime.totalReports);
  } finally {
    restoreMockStoreSnapshot(snap);
    invalidateDashboardStatsCache();
  }
});

test("Parallelized paged queries, getReport, and SQL export filtering return accurate results", async () => {
  const snap = exportMockStoreSnapshot();
  invalidatePartsCache();

  try {
    const [reportsPage, partsPage, usersPage, auditPage, detail] =
      await Promise.all([
        listReportsPaged({ page: 1, pageSize: 10 }),
        listPartsPaged({ page: 1, pageSize: 10, active: "active" }),
        listUsersPaged({ page: 1, pageSize: 10 }),
        listAuditEntries({ page: 1, pageSize: 10 }),
        getReport("10000000-0000-4000-8000-000000000001"),
      ]);

    assert.ok(reportsPage.rows.length > 0);
    assert.ok(reportsPage.total >= reportsPage.rows.length);

    assert.ok(partsPage.rows.length > 0);
    assert.ok(partsPage.total >= partsPage.rows.length);

    assert.ok(usersPage.rows.length > 0);
    assert.ok(usersPage.total >= usersPage.rows.length);

    assert.ok(auditPage.rows.length > 0);
    assert.ok(auditPage.total >= auditPage.rows.length);

    assert.ok(detail, "Expected seeded report detail");
    assert.equal(detail.report.id, "10000000-0000-4000-8000-000000000001");
    assert.ok(Array.isArray(detail.items));
    assert.ok(Array.isArray(detail.revisions));
    assert.ok(Array.isArray(detail.photos));

    const exported = await listFinalizedReportsForExport({
      yearFrom: 2021,
      yearTo: 2023,
      includeItems: true,
    });
    assert.ok(exported.rows.length > 0);
    for (const r of exported.rows) {
      assert.ok(
        r.manufactureYear != null &&
          r.manufactureYear >= 2021 &&
          r.manufactureYear <= 2023,
      );
    }
  } finally {
    restoreMockStoreSnapshot(snap);
    invalidatePartsCache();
  }
});
