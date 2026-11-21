import "server-only";
import { isUsingMockDb, pool } from "~db/index";

type MemBucket = { count: number; resetAt: number };

const g = globalThis as unknown as { __apiRateLimits?: Map<string, MemBucket> };
const memStore: Map<string, MemBucket> = (g.__apiRateLimits ??= new Map());

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Sliding-window rate limiter backed by PostgreSQL (`rate_limits`) when available,
 * falling back transparently to process memory in mock/unmigrated setups.
 */
export async function checkRateLimit(opts: {
  key: string;
  max: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const { key, max, windowMs } = opts;
  const now = Date.now();
  const dbKey = `rl:${key}`;

  if (!isUsingMockDb()) {
    try {
      const nextReset = new Date(now + windowMs);
      const { rows } = await pool.query<{ hits: number; reset_at: Date }>(
        `INSERT INTO rate_limits (key, hits, reset_at, updated_at)
         VALUES ($1, 1, $2, now())
         ON CONFLICT (key) DO UPDATE SET
           hits = CASE
             WHEN rate_limits.reset_at IS NULL OR rate_limits.reset_at <= now() THEN 1
             ELSE rate_limits.hits + 1
           END,
           reset_at = CASE
             WHEN rate_limits.reset_at IS NULL OR rate_limits.reset_at <= now() THEN $2
             ELSE rate_limits.reset_at
           END,
           updated_at = now()
         RETURNING hits, reset_at`,
        [dbKey, nextReset],
      );
      const row = rows[0];
      const hits = Number(row?.hits ?? 1);
      const resetMs = row?.reset_at ? new Date(row.reset_at).getTime() : now + windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - now) / 1000));
      return {
        allowed: hits <= max,
        remaining: Math.max(0, max - hits),
        retryAfterSeconds,
      };
    } catch {
      // Fall back to process memory if rate_limits table hasn't been migrated yet
    }
  }

  const cur = memStore.get(dbKey);
  if (!cur || cur.resetAt <= now) {
    memStore.set(dbKey, { count: 1, resetAt: now + windowMs });
    if (memStore.size > 5000) {
      for (const [k, b] of memStore) {
        if (b.resetAt <= now) memStore.delete(k);
      }
    }
    return {
      allowed: true,
      remaining: Math.max(0, max - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  cur.count += 1;
  memStore.set(dbKey, cur);
  const retryAfterSeconds = Math.max(1, Math.ceil((cur.resetAt - now) / 1000));
  return {
    allowed: cur.count <= max,
    remaining: Math.max(0, max - cur.count),
    retryAfterSeconds,
  };
}
