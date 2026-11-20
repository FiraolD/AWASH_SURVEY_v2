import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { createMockDb } from "./mock";
import { formatErrorDetails, recordErrorLog } from "@/lib/system/errorLog";

const url = process.env.DATABASE_URL;
const allowMockDb =
  process.env.NODE_ENV !== "production" ||
  process.env.NEXT_PHASE === "phase-production-build";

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
  if (!allowMockDb) {
    const details = reason ? formatErrorDetails(reason) : null;
    recordErrorLog({
      level: "error",
      source: "database",
      message: `PostgreSQL unavailable; refusing to switch to mock mode${details ? `: ${details.message}` : "."}`,
      stack: details?.stack,
      meta: { code: getConnectionErrorCode(reason) },
    });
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

function logDatabaseError(source: string, err: unknown): void {
  const details = formatErrorDetails(err);
  recordErrorLog({
    level: "error",
    source,
    message: details.message,
    stack: details.stack,
  });
}

function callDatabaseMethod(
  receiver: unknown,
  method: string,
  args: unknown[],
): unknown {
  if (!receiver || typeof receiver !== "object") {
    throw new TypeError(`Cannot call database method "${method}".`);
  }
  const candidate = Reflect.get(receiver, method);
  if (typeof candidate !== "function") {
    throw new TypeError(`Database method "${method}" is unavailable.`);
  }
  return Reflect.apply(candidate, receiver, args);
}

async function replayOnMock(
  calls: Array<{ method: string; args: unknown[] }>,
) {
  let cur: unknown = getMockDb();
  for (const c of calls) {
    cur = callDatabaseMethod(cur, c.method, c.args);
  }
  return await cur;
}

function createBuilderProxy(
  realBuilder: unknown,
  calls: Array<{ method: string; args: unknown[] }>,
): unknown {
  const executeWithFallback = async () => {
    if (globalForDb.useMock) {
      return replayOnMock(calls);
    }
    try {
      if (realBuilder == null) {
        throw new Error("PostgreSQL query builder is unavailable.");
      }
      return await realBuilder;
    } catch (err) {
      if (isDbConnectionError(err)) {
        if (activateMockFallback(err)) return replayOnMock(calls);
      } else {
        logDatabaseError("database:query", err);
      }
      throw err;
    }
  };

  const base: Record<string, unknown> = {
    then(
      resolve?: ((value: unknown) => unknown) | null,
      reject?: ((reason: unknown) => unknown) | null,
    ) {
      return executeWithFallback().then(resolve, reject);
    },
    catch(onRejected?: ((reason: unknown) => unknown) | null) {
      return executeWithFallback().catch(onRejected);
    },
    finally(onFinally?: (() => void) | null) {
      return executeWithFallback().finally(onFinally ?? undefined);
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
          const nextReal = globalForDb.useMock
            ? null
            : callDatabaseMethod(realBuilder, prop, args);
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
  return new Proxy(realDb, {
    get(target, prop, receiver) {
      if (prop === "select" || prop === "insert" || prop === "update" || prop === "delete") {
        return (...args: unknown[]) => {
          const realBuilder = globalForDb.useMock
            ? null
            : callDatabaseMethod(target, prop, args);
          return createBuilderProxy(realBuilder, [{ method: prop, args }]);
        };
      }

      if (prop === "execute") {
        return async (...args: unknown[]) => {
          if (globalForDb.useMock) {
            return callDatabaseMethod(getMockDb(), "execute", args);
          }
          try {
            return await callDatabaseMethod(target, "execute", args);
          } catch (err) {
            if (isDbConnectionError(err)) {
              if (activateMockFallback(err)) {
                return callDatabaseMethod(getMockDb(), "execute", args);
              }
            } else {
              logDatabaseError("database:query", err);
            }
            throw err;
          }
        };
      }

      if (prop === "transaction") {
        return async (...args: unknown[]) => {
          if (globalForDb.useMock) {
            return callDatabaseMethod(getMockDb(), "transaction", args);
          }
          try {
            return await callDatabaseMethod(target, "transaction", args);
          } catch (err) {
            if (isDbConnectionError(err)) {
              if (activateMockFallback(err)) {
                return callDatabaseMethod(getMockDb(), "transaction", args);
              }
            } else {
              logDatabaseError("database:transaction", err);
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

let pool: Pool;
let db: NodePgDatabase<typeof schema>;

if (!url) {
  if (!allowMockDb) {
    throw new Error("DATABASE_URL must be configured in production.");
  }
  if (!globalForDb.useMock) {
    console.info(
      "[db] DATABASE_URL not set — using in-memory mock database (data resets on restart).",
    );
  }
  globalForDb.useMock = true;
  pool = createDummyPool();
  db = globalForDb.db ?? getMockDb();
  globalForDb.db = db;
} else {
  try {
    if (!globalForDb.pool) {
      const createdPool = new Pool({
        connectionString: url,
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 1_500,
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
    if (!activateMockFallback(err)) throw err;
    pool = createDummyPool();
    db = getMockDb();
    globalForDb.db = db;
  }
}

export function isUsingMockDb(): boolean {
  return Boolean(globalForDb.useMock);
}

const isMockDb = Boolean(globalForDb.useMock);

export { pool, db, isMockDb, schema };
export type DB = typeof db;