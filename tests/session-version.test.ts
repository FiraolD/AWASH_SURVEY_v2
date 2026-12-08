import assert from "node:assert/strict";
import test from "node:test";
import { isSessionVersionCurrent } from "../src/server/session-version";

test("session versions invalidate tokens after a password or account reset", () => {
  assert.equal(isSessionVersionCurrent(3, 3), true);
  assert.equal(isSessionVersionCurrent(2, 3), false);
  assert.equal(isSessionVersionCurrent(undefined, 1), false);
});

test("legacy tokens without a version remain valid before any revocation", () => {
  assert.equal(isSessionVersionCurrent(undefined, 0), true);
  assert.equal(isSessionVersionCurrent("invalid", 0), false);
});
