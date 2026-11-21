import "server-only";
import { isUsingMockDb, pool } from "~db/index";
import { env } from "@/lib/env";
import {
  clearErrorLogs,
  getErrorLogs,
  getErrorLogSummary,
  registerErrorSink,
  type ErrorLogEntry,
  type ErrorLogLevel,
  type ErrorLogSummary,
} from "@/lib/system/errorLog";

let registered = false;

export function initPersistentErrorSink(): void {
  if (registered) return;
  registered = true;

  registerErrorSink((entry) => {
    // 1. Persist to PostgreSQL system_error_logs when connected
    if (!isUsingMockDb()) {
      void pool
        .query(
          `INSERT INTO system_error_logs
            (at, level, source, message, stack, route, user_id, user_email, meta)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
          [
            new Date(entry.timestamp),
            entry.level,
            entry.source,
            entry.message,
            entry.stack,
            entry.route,
            entry.userId,
            entry.userEmail,
            entry.meta ? JSON.stringify(entry.meta) : null,
          ],
        )
        .catch(() => {
          // Silently ignore if table isn't migrated yet or connection drops
        });
    }

    // 2. Forward critical errors to external telemetry webhook if configured
    if (env.ERROR_WEBHOOK_URL && entry.level === "error") {
      void fetch(env.ERROR_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          app: env.NEXT_PUBLIC_APP_NAME,
          env: env.NODE_ENV,
          ...entry,
        }),
      }).catch(() => {
        // Never allow telemetry failure to disrupt application flow
      });
    }
  });
}

// Auto-register when imported on server
initPersistentErrorSink();

export async function queryErrorLogs(opts?: {
  level?: ErrorLogLevel | "all";
  q?: string;
  limit?: number;
}): Promise<ErrorLogEntry[]> {
  if (!isUsingMockDb()) {
    try {
      const clauses: string[] = [];
      const params: unknown[] = [];

      if (opts?.level && opts.level !== "all") {
        params.push(opts.level);
        clauses.push(`level = $${params.length}`);
      }

      const needle = opts?.q?.trim();
      if (needle) {
        params.push(`%${needle}%`);
        const p = `$${params.length}`;
        clauses.push(
          `(message ILIKE ${p} OR source ILIKE ${p} OR COALESCE(route, '') ILIKE ${p} OR COALESCE(user_email, '') ILIKE ${p})`,
        );
      }

      const limit = Math.max(1, Math.min(300, opts?.limit ?? 150));
      params.push(limit);

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
      const { rows } = await pool.query<{
        id: number;
        at: Date;
        level: string;
        source: string;
        message: string;
        stack: string | null;
        route: string | null;
        user_id: string | null;
        user_email: string | null;
        meta: Record<string, unknown> | null;
      }>(
        `SELECT id, at, level, source, message, stack, route, user_id, user_email, meta
         FROM system_error_logs
         ${whereSql}
         ORDER BY at DESC, id DESC
         LIMIT $${params.length}`,
        params,
      );

      return rows.map((r) => ({
        id: `db_${r.id}`,
        timestamp: new Date(r.at).toISOString(),
        level: r.level === "warn" ? "warn" : "error",
        source: r.source,
        message: r.message,
        stack: r.stack,
        route: r.route,
        userId: r.user_id,
        userEmail: r.user_email,
        meta: r.meta,
      }));
    } catch {
      // Fallback to in-memory ring buffer if table isn't migrated yet
    }
  }

  return getErrorLogs(opts);
}

export async function queryErrorLogSummary(): Promise<ErrorLogSummary> {
  if (!isUsingMockDb()) {
    try {
      const { rows } = await pool.query<{
        total: number;
        error_count: number;
        warn_count: number;
        latest_at: Date | null;
      }>(
        `SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE level <> 'warn')::int AS error_count,
          count(*) FILTER (WHERE level = 'warn')::int AS warn_count,
          max(at) AS latest_at
         FROM system_error_logs`,
      );
      const r = rows[0];
      return {
        total: r?.total ?? 0,
        errorCount: r?.error_count ?? 0,
        warnCount: r?.warn_count ?? 0,
        latestAt: r?.latest_at ? new Date(r.latest_at).toISOString() : null,
      };
    } catch {
      // Fallback to ring buffer
    }
  }

  return getErrorLogSummary();
}

export async function clearAllErrorLogs(): Promise<number> {
  let cleared = clearErrorLogs();
  if (!isUsingMockDb()) {
    try {
      const res = await pool.query("DELETE FROM system_error_logs");
      cleared = Math.max(cleared, Number(res.rowCount ?? 0));
    } catch {
      // ignore if table not present
    }
  }
  return cleared;
}
