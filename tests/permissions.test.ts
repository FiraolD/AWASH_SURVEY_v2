import assert from "node:assert/strict";
import test from "node:test";
import { can } from "../src/lib/permissions";
import {
  missingHeaderFields,
  newItemSchema,
  reportHeaderSchema,
} from "../src/lib/zod";

test("RBAC capability matrix isolates admin, supervisor, and surveyor roles", () => {
  // Admin has full access
  assert.equal(can("admin", "sql.run"), true);
  assert.equal(can("admin", "users.manage"), true);
  assert.equal(can("admin", "audit.view"), true);
  assert.equal(can("admin", "reports.void"), true);

  // Supervisor can manage parts & void reports, not manage users or run SQL
  assert.equal(can("supervisor", "reports.void"), true);
  assert.equal(can("supervisor", "parts.edit"), true);
  assert.equal(can("supervisor", "users.manage"), false);
  assert.equal(can("supervisor", "audit.view"), false);
  assert.equal(can("supervisor", "sql.run"), false);

  // Surveyor can edit/finalize/reopen own reports, cannot void or manage catalog/users
  assert.equal(can("surveyor", "reports.edit"), true);
  assert.equal(can("surveyor", "reports.finalize"), true);
  assert.equal(can("surveyor", "reports.reopen"), true);
  assert.equal(can("surveyor", "reports.void"), false);
  assert.equal(can("surveyor", "parts.edit"), false);
  assert.equal(can("surveyor", "users.manage"), false);

  // Unknown or undefined roles have no privileges
  assert.equal(can(undefined, "reports.view"), false);
  assert.equal(can("guest", "reports.view"), false);
});

test("missingHeaderFields identifies incomplete finalized report headers", () => {
  const missingAll = missingHeaderFields({});
  assert.deepEqual(missingAll, [
    "coverage",
    "reportDate",
    "branchId",
    "vehicleType",
    "plateNo",
    "manufactureYear",
    "chassisNo",
    "model",
  ]);

  const missingNone = missingHeaderFields({
    coverage: "comprehensive",
    reportDate: "2026-05-12",
    branchId: 1,
    vehicleType: "Sedan",
    plateNo: "AA-2-B12345",
    manufactureYear: 2022,
    chassisNo: "JTMHV05J804123456",
    model: "Corolla",
  });
  assert.deepEqual(missingNone, []);
});

test("reportHeaderSchema validates year range and date format", () => {
  const valid = reportHeaderSchema.safeParse({
    coverage: "third_party",
    reportDate: "2026-06-01",
    branchId: 2,
    vehicleType: "Pickup",
    plateNo: "AA-3-C99881",
    manufactureYear: 2020,
    chassisNo: "AHTBA3CD901234567",
    model: "Hilux",
  });
  assert.equal(valid.success, true);

  const badYear = reportHeaderSchema.safeParse({
    coverage: "comprehensive",
    reportDate: "2026-06-01",
    branchId: 1,
    vehicleType: "Sedan",
    plateNo: "AA-1-12345",
    manufactureYear: 1890,
    chassisNo: "ABC123",
    model: "Model T",
  });
  assert.equal(badYear.success, false);
});

test("newItemSchema enforces condition on replace items and forbids it on repair items", () => {
  const reportId = "10000000-0000-4000-8000-000000000001";

  const replaceMissingCond = newItemSchema.safeParse({
    reportId,
    action: "replace",
    partId: null,
    names: { en: "Front bumper" },
  });
  assert.equal(replaceMissingCond.success, false);

  const replaceValid = newItemSchema.safeParse({
    reportId,
    action: "replace",
    partId: null,
    names: { en: "Front bumper", am: "የፊት ፓራውልት" },
    condition: "new",
    origin: "genuine",
    isRecovery: true,
    quantity: 1,
  });
  assert.equal(replaceValid.success, true);

  const repairWithCond = newItemSchema.safeParse({
    reportId,
    action: "repair",
    partId: null,
    names: { en: "Rear door" },
    condition: "used",
  });
  assert.equal(repairWithCond.success, false);
});
