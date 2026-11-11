import test from "node:test";
import assert from "node:assert/strict";
import {
  can,
  canAccessReport,
  canChangeReportBranch,
  isSingleReportSelection,
} from "./authorization-policy";

test("capability matrix grants only explicitly configured capabilities", () => {
  assert.equal(can("admin", "users.manage"), true);
  assert.equal(can("supervisor", "users.manage"), false);
  assert.equal(can("surveyor", "parts.edit"), false);
  assert.equal(can("surveyor", "reports.finalize"), true);
  assert.equal(can("unknown", "reports.view"), false);
  assert.equal(can(undefined, "reports.view"), false);
});

test("surveyors can access only reports they own", () => {
  assert.equal(canAccessReport("surveyor", "user-a", "user-a"), true);
  assert.equal(canAccessReport("surveyor", "user-a", "user-b"), false);
  assert.equal(canAccessReport("supervisor", "user-a", "user-b"), true);
  assert.equal(canAccessReport("admin", "user-a", "user-b"), true);
  assert.equal(canAccessReport(undefined, "user-a", "user-a"), false);
});

test("only administrators may change report branch", () => {
  assert.equal(canChangeReportBranch("admin"), true);
  assert.equal(canChangeReportBranch("supervisor"), false);
  assert.equal(canChangeReportBranch("surveyor"), false);
  assert.equal(canChangeReportBranch(undefined), false);
});

test("bulk selections must contain IDs from one report", () => {
  assert.equal(isSingleReportSelection(["report-a", "report-a"]), true);
  assert.equal(isSingleReportSelection(["report-a", "report-b"]), false);
  assert.equal(isSingleReportSelection([]), false);
});
