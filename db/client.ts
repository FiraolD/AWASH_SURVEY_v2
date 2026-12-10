import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { createMockDb } from "./mock";
import {
  formatErrorDetails,
  recordErrorLog,
  registerErrorSink,
} from "@/lib/system/errorLog";

const url = process.env.DATABASE_URL?.trim();

function isStrictProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    process.env.ALLOW_MOCK_DB_IN_PROD !== "true"
  );
}

function buildPgSslConfig(connStr: string): { rejectUnauthorized: boolean } | undefined {
  const mode = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (mode === "disable") return undefined;
  if (mode === "verify-full" || connStr.includes("sslmode=verify-full")) {
    return { rejectUnauthorized: true };
  }
  if (mode === "require" || connStr.includes("sslmode=require")) {
    return { rejectUnauthorized: false };
  }
  return undefined;
}

const globalForDb = globalThis as unknown as {
  pool?: Pool;
  realDb?: NodePgDatabase<typeof schema>;
  mockDb?: NodePgDatabase<typeof schema>;
  db?: NodePgDatabase<typeof schema>;
  useMock?: boolean;
};

function getMockDb(): NodePgDatabase<typeof schema> {
  if (!globalForDb.mockDb) {
    globalForDb.mockDb = createMockDb();
  }
  return globalForDb.mockDb;
}

function createDummyPool(): Pool {
  return {
    query: async () => ({ rows: [] }),
    connect: async () => ({
      query: async () => ({ rows: [] }),
      release: () => {},
    }),
    on: () => undefined,
  } as unknown as Pool;
}

const CONN_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOENT",
  "EAI_AGAIN",
  "EPIPE",
  "57P03",
  "57P01",
  "08001",
  "08006",
]);

function isDbConnectionError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as {
    code?: string;
    message?: string;
    errors?: unknown[];
    cause?: unknown;
  };
  if (anyErr.code && CONN_ERROR_CODES.has(anyErr.code)) return true;
  if (Array.isArray(anyErr.errors) && anyErr.errors.some(isDbConnectionError)) {
    return true;
  }
  if (anyErr.cause && isDbConnectionError(anyErr.cause)) return true;
  const msg = String(anyErr.message ?? "");
  return /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|Connection terminated|timeout expired/i.test(
    msg,
  );
}

function getConnectionErrorCode(err: unknown): string {
  if (!err || typeof err !== "object") return "unreachable";
  const anyErr = err as {
    code?: string;
    cause?: unknown;
    errors?: unknown[];
  };
  if (anyErr.code) return anyErr.code;
  if (anyErr.cause) return getConnectionErrorCode(anyErr.cause);
  if (Array.isArray(anyErr.errors) && anyErr.errors.length > 0) {
    return getConnectionErrorCode(anyErr.errors[0]);
  }
  return "unreachable";
}

function activateMockFallback(reason?: unknown): boolean {
  if (isStrictProductionRuntime()) {
    const code = getConnectionErrorCode(reason);
    const msg = `[db] PostgreSQL unavailable in strict production (${code}) — refusing mock fallback.`;
    console.error(msg);
    if (reason) {
      const details = formatErrorDetails(reason);
      recordErrorLog({
        level: "error",
        source: "database",
        message: msg,
        stack: details.stack,
        meta: { code, strictProduction: true },
      });
    }
    return false;
  }

  if (!globalForDb.useMock) {
    const code = getConnectionErrorCode(reason);
    const msg = `[db] PostgreSQL unavailable (${code}) — using in-memory mock database.`;
    console.info(msg);
    if (reason) {
      const details = formatErrorDetails(reason);
      recordErrorLog({
        level: "warn",
        source: "database",
        message: msg,
        stack: details.stack,
        meta: { code },
      });
    }
    globalForDb.useMock = true;
  }
  return true;
}

async function replayOnMock(
  calls: Array<{ method: string; args: unknown[] }>,
) {
  let cur: any = getMockDb();
  for (const c of calls) {
    cur = cur[c.method](...c.args);
  }
  return await cur;
}

function createBuilderProxy(
  realBuilder: any,
  calls: Array<{ method: string; args: unknown[] }>,
): any {
  const executeWithFallback = async () => {
    if (globalForDb.useMock) {
      return replayOnMock(calls);
    }
    try {
      return await realBuilder;
    } catch (err) {
      if (isDbConnectionError(err) && activateMockFallback(err)) {
        return replayOnMock(calls);
      }
      const details = formatErrorDetails(err);
      recordErrorLog({
        level: "error",
        source: "database:query",
        message: details.message,
        stack: details.stack,
      });
      throw err;
    }
  };

  const base: Record<string, unknown> = {
    then(resolve: any, reject: any) {
      return executeWithFallback().then(resolve, reject);
    },
    catch(reject: any) {
      return executeWithFallback().catch(reject);
    },
    finally(cb: any) {
      return executeWithFallback().finally(cb);
    },
    execute() {
      return executeWithFallback();
    },
  };

  return new Proxy(base, {
    get(target, prop, receiver) {
      if (prop in target) return Reflect.get(target, prop, receiver);
      if (typeof prop === "string") {
        return (...args: unknown[]) => {
          const nextCalls = [...calls, { method: prop, args }];
          const nextReal = globalForDb.useMock ? null : realBuilder?.[prop]?.(...args);
          return createBuilderProxy(nextReal, nextCalls);
        };
      }
      return undefined;
    },
  });
}

function createResilientDb(
  realDb: NodePgDatabase<typeof schema>,
): NodePgDatabase<typeof schema> {
  return new Proxy(realDb as any, {
    get(target, prop, receiver) {
      if (prop === "select" || prop === "insert" || prop === "update" || prop === "delete") {
        return (...args: unknown[]) => {
          const realBuilder = globalForDb.useMock
            ? null
            : (target as any)[prop](...args);
          return createBuilderProxy(realBuilder, [{ method: prop, args }]);
        };
      }

      if (prop === "execute") {
        return async (...args: unknown[]) => {
          if (globalForDb.useMock) {
            return (getMockDb() as any).execute(...args);
          }
          try {
            return await (target as any).execute(...args);
          } catch (err) {
            if (isDbConnectionError(err) && activateMockFallback(err)) {
              return (getMockDb() as any).execute(...args);
            }
            throw err;
          }
        };
      }

      if (prop === "transaction") {
        return async (fn: any, config?: any) => {
          if (globalForDb.useMock) {
            return getMockDb().transaction(fn);
          }
          try {
            return await target.transaction(fn, config);
          } catch (err) {
            if (isDbConnectionError(err) && activateMockFallback(err)) {
              return getMockDb().transaction(fn);
            }
            throw err;
          }
        };
      }

      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as NodePgDatabase<typeof schema>;
}

function createFailingPool(errorMessage: string): Pool {
  const rejectOp = async () => {
    throw new Error(errorMessage);
  };
  return {
    query: rejectOp,
    connect: rejectOp,
    on: () => undefined,
  } as unknown as Pool;
}

let pool: Pool;
let db: NodePgDatabase<typeof schema>;

if (!url) {
  if (isStrictProductionRuntime()) {
    const msg =
      "[db] DATABASE_URL is not configured in production and ALLOW_MOCK_DB_IN_PROD is not enabled.";
    console.error(msg);
    globalForDb.useMock = false;
    pool = createFailingPool(msg);
    const failProxy = createBuilderProxy(Promise.reject(new Error(msg)), []);
    db = new Proxy(
      {},
      {
        get() {
          return () => failProxy;
        },
      },
    ) as unknown as NodePgDatabase<typeof schema>;
  } else {
    if (!globalForDb.useMock) {
      console.info(
        "[db] DATABASE_URL not set — using in-memory mock database (data resets on restart).",
      );
    }
    globalForDb.useMock = true;
    pool = createDummyPool();
    db = globalForDb.db ?? getMockDb();
    globalForDb.db = db;
  }
} else {
  try {
    if (!globalForDb.pool) {
      const ssl = buildPgSslConfig(url);
      const statementTimeoutMs = Math.max(
        3_000,
        Number(process.env.PG_STATEMENT_TIMEOUT_MS ?? 15_000) || 15_000,
      );
      const createdPool = new Pool({
        connectionString: url,
        max: Number(process.env.PG_POOL_MAX ?? 15) || 15,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 3_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10_000,
        statement_timeout: statementTimeoutMs,
        idle_in_transaction_session_timeout: 15_000,
        options: "-c lock_timeout=5000",
        ...(ssl ? { ssl } : {}),
      });
      createdPool.on("error", (err) => {
        if (isDbConnectionError(err)) {
          activateMockFallback(err);
        }
      });
      globalForDb.pool = createdPool;
    }
    pool = globalForDb.pool;
    const realDb = globalForDb.realDb ?? drizzle(pool, { schema });
    globalForDb.realDb = realDb;
    db = globalForDb.db ?? createResilientDb(realDb);
    globalForDb.db = db;
  } catch (err) {
    if (!activateMockFallback(err)) {
      throw err;
    }
    pool = createDummyPool();
    db = getMockDb();
    globalForDb.db = db;
  }
}

export function isUsingMockDb(): boolean {
  return Boolean(globalForDb.useMock);
}

registerErrorSink((entry) => {
  if (isUsingMockDb()) return;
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
      // Silently ignore if table isn't migrated yet or pool is down
    });
}, "postgres");

const isMockDb = Boolean(globalForDb.useMock);

export { pool, db, isMockDb, schema };
export type DB = typeof db;