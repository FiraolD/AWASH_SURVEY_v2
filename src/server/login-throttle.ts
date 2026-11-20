import "server-only";
import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "~db/index";
import { env } from "@/lib/env";

const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;
const LOCK_MS = 5 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export type LoginKey = {
  usernameHash: string;
  sourceHash: string;
};

let cleanupAfter = 0;

function hash(value: string): string {
  return createHmac("sha256", env.AUTH_SECRET).update(value).digest("hex");
}

export function loginUsernameHash(username: string): string {
  return hash(`username:${username.trim().toLowerCase()}`);
}

/** Trust the forwarded address only when the deployment proxy is configured to overwrite it. */
export function trustedClientAddress(headers: Headers): string {
  if (process.env.TRUST_PROXY_HEADERS !== "true") return "unavailable";
  const forwarded = headers.get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unavailable";
}

export function loginKey(username: string, address?: string | null): LoginKey {
  return {
    usernameHash: loginUsernameHash(username),
    sourceHash: hash(`source:${address?.trim() || "unavailable"}`),
  };
}

function asDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function loginLock(
  key: LoginKey,
): Promise<{ locked: boolean; minutes: number }> {
  const result = await db.execute<{ locked_until: Date | string | null }>(
    sql`SELECT locked_until
        FROM login_attempts
        WHERE username_hash = ${key.usernameHash}
          AND source_hash = ${key.sourceHash}`,
  );
  const lockedUntil = asDate(result.rows[0]?.locked_until);
  if (!lockedUntil || lockedUntil.getTime() <= Date.now()) {
    return { locked: false, minutes: 0 };
  }
  return {
    locked: true,
    minutes: Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 60_000)),
  };
}

export async function registerLoginFailure(key: LoginKey): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      INSERT INTO login_attempts (username_hash, source_hash, failures, window_started_at)
      VALUES (${key.usernameHash}, ${key.sourceHash}, 0, now())
      ON CONFLICT (username_hash, source_hash) DO NOTHING
    `);

    const result = await tx.execute<{
      failures: number;
      window_started_at: Date | string;
      locked_until: Date | string | null;
    }>(sql`
      SELECT failures, window_started_at, locked_until
      FROM login_attempts
      WHERE username_hash = ${key.usernameHash}
        AND source_hash = ${key.sourceHash}
      FOR UPDATE
    `);

    const current = result.rows[0];
    if (!current) throw new Error("Failed to load login throttle state.");

    const now = Date.now();
    const lockedUntil = asDate(current.locked_until);
    if (lockedUntil && lockedUntil.getTime() > now) return;

    const windowStartedAt = asDate(current.window_started_at);
    const windowExpired =
      !windowStartedAt || now - windowStartedAt.getTime() >= WINDOW_MS;
    const failures = (windowExpired ? 0 : current.failures) + 1;
    const locked = failures >= MAX_FAILS;

    await tx.execute(sql`
      UPDATE login_attempts
      SET failures = ${locked ? 0 : failures},
          window_started_at = ${locked || windowExpired ? new Date(now) : windowStartedAt},
          locked_until = ${locked ? new Date(now + LOCK_MS) : null},
          updated_at = now()
      WHERE username_hash = ${key.usernameHash}
        AND source_hash = ${key.sourceHash}
    `);
  });

  const now = Date.now();
  if (now >= cleanupAfter) {
    cleanupAfter = now + CLEANUP_INTERVAL_MS;
    await db.execute(
      sql`DELETE FROM login_attempts WHERE updated_at < now() - interval '1 day'`,
    );
  }
}

export async function clearLoginFailures(key: LoginKey): Promise<void> {
  await db.execute(sql`
    DELETE FROM login_attempts
    WHERE username_hash = ${key.usernameHash}
      AND source_hash = ${key.sourceHash}
  `);
}
