import assert from "node:assert/strict";
import test from "node:test";

test("mock database mode applies and clears login throttles", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "";

  try {
    const { clearLoginFailures, loginKey, loginLock, registerLoginFailure } =
      await import("./login-throttle");
    const key = loginKey(`test-${crypto.randomUUID()}`);

    assert.deepEqual(await loginLock(key), { locked: false, minutes: 0 });

    for (let attempt = 0; attempt < 4; attempt++) {
      await registerLoginFailure(key);
    }
    assert.deepEqual(await loginLock(key), { locked: false, minutes: 0 });

    await registerLoginFailure(key);
    assert.deepEqual(await loginLock(key), { locked: true, minutes: 5 });

    await clearLoginFailures(key);
    assert.deepEqual(await loginLock(key), { locked: false, minutes: 0 });
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});
