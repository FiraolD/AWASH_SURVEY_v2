// Brute-force protection for the main sign-in.
// Persists lockouts to PostgreSQL (`rate_limits`) when connected, with seamless
// in-memory fallback for preview/mock mode or before migration 0007 runs.
import { isUsingMockDb, pool } from "~db/index";

const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;
const LOCK_MS = 5 * 60 * 1000;

type Rec = { fails: number[]; lockedUntil: number };
const g = globalThis as unknown as { __loginThrottle?: Map<string, Rec> };
const store: Map<string, Rec> = (g.__loginThrottle ??= new Map());

/** Key = username (+ client address when a proxy forwards it; direct LAN access has none). */
export function loginKey(username: string, ip?: string | null): string {
  return `${username.trim().toLowerCase()}|${ip ?? ""}`;
}

export async function loginLock(
  key: string,
): Promise<{ locked: boolean; minutes: number }> {
  const now = Date.now();
  const dbKey = `auth:${key}`;

  if (!isUsingMockDb()) {
    try {
      const { rows } = await pool.query<{ locked_until: Date | null }>(
        "SELECT locked_until FROM rate_limits WHERE key = $1 LIMIT 1",
        [dbKey],
      );
      const lockedMs = rows[0]?.locked_until
        ? new Date(rows[0].locked_until).getTime()
        : 0;
      if (lockedMs > now) {
        return {
          locked: true,
          minutes: Math.max(1, Math.ceil((lockedMs - now) / 60000)),
        };
      }
      return { locked: false, minutes: 0 };
    } catch {
      // Fallback to in-memory if rate_limits table doesn't exist yet
    }
  }

  const rec = store.get(key);
  if (rec && rec.lockedUntil > now) {
    return {
      locked: true,
      minutes: Math.max(1, Math.ceil((rec.lockedUntil - now) / 60000)),
    };
  }
  return { locked: false, minutes: 0 };
}

export async function registerLoginFailure(key: string): Promise<void> {
  const now = Date.now();
  const dbKey = `auth:${key}`;

  if (!isUsingMockDb()) {
    try {
      const { rows } = await pool.query<{
        fails: number[] | null;
        locked_until: Date | null;
      }>("SELECT fails, locked_until FROM rate_limits WHERE key = $1 LIMIT 1", [
        dbKey,
      ]);
      const prevFails = Array.isArray(rows[0]?.fails) ? rows[0]!.fails! : [];
      const recentFails = prevFails.filter((t) => now - Number(t) < WINDOW_MS);
      recentFails.push(now);

      let nextLockedUntil: Date | null = rows[0]?.locked_until
        ? new Date(rows[0].locked_until)
        : null;
      let storedFails = recentFails;
      if (recentFails.length >= MAX_FAILS) {
        nextLockedUntil = new Date(now + LOCK_MS);
        storedFails = [];
      }

      await pool.query(
        `INSERT INTO rate_limits (key, fails, locked_until, updated_at)
         VALUES ($1, $2::jsonb, $3, now())
         ON CONFLICT (key) DO UPDATE SET
           fails = EXCLUDED.fails,
           locked_until = EXCLUDED.locked_until,
           updated_at = now()`,
        [dbKey, JSON.stringify(storedFails), nextLockedUntil],
      );
      return;
    } catch {
      // Fallback to in-memory
    }
  }

  const rec = store.get(key) ?? { fails: [], lockedUntil: 0 };
  rec.fails = rec.fails.filter((t) => now - t < WINDOW_MS);
  rec.fails.push(now);
  if (rec.fails.length >= MAX_FAILS) {
    rec.lockedUntil = now + LOCK_MS;
    rec.fails = [];
  }
  store.set(key, rec);
  if (store.size > 5000) {
    for (const [k, r] of store) {
      if (r.lockedUntil < now && r.fails.length === 0) store.delete(k);
    }
  }
}

export async function clearLoginFailures(key: string): Promise<void> {
  store.delete(key);
  if (!isUsingMockDb()) {
    try {
      await pool.query("DELETE FROM rate_limits WHERE key = $1", [`auth:${key}`]);
    } catch {
      // ignore
    }
  }
}

/** Admin password reset: lift any lock on that account, whatever address it came from. */
export async function clearUserLock(username: string): Promise<void> {
  const prefix = username.trim().toLowerCase() + "|";
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) store.delete(k);
  }
  if (!isUsingMockDb()) {
    try {
      await pool.query("DELETE FROM rate_limits WHERE key LIKE $1", [
        `auth:${prefix}%`,
      ]);
    } catch {
      // ignore
    }
  }
}
