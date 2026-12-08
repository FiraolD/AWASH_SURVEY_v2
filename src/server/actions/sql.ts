"use server";

import "server-only";
import { Pool } from "pg";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { revalidatePath } from "next/cache";
import { db, isUsingMockDb } from "~db/index";
import { auditLog } from "~db/schema";
import { requireRole } from "@/server/permissions";
import { env } from "@/lib/env";
import { readdir } from "node:fs/promises";
import { inspectSql } from "@/server/sql-guard";

/* ------------------------------------------------------------------ */
/* Connection: one-shot pool, never reused between requests            */
/* ------------------------------------------------------------------ */

async function withConnection<T>(fn: (client: import("pg").PoolClient) => Promise<T>): Promise<T> {
  const connStr = env.SQL_CONSOLE_DATABASE_URL || env.DATABASE_URL;
  if (!connStr || isUsingMockDb()) {
    throw new Error("SQL console requires a connected PostgreSQL database (currently running in in-memory mock mode).");
  }
  const sslOpt =
    env.DATABASE_SSL === "verify-full"
      ? { rejectUnauthorized: true }
      : env.DATABASE_SSL === "require"
        ? { rejectUnauthorized: false }
        : undefined;
  const pool = new Pool({
    connectionString: connStr,
    max: 1,
    idleTimeoutMillis: 1000,
    connectionTimeoutMillis: 5000,
    ...(sslOpt ? { ssl: sslOpt } : {}),
  });
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
    await pool.end();
  }
}

/* ------------------------------------------------------------------ */
/* Result normalization                                                */
/* ------------------------------------------------------------------ */

type ResultSet = {
  command: string;
  rowCount: number;
  rows: Record<string, unknown>[];
  columns: string[];
};

export type SqlRunResult = {
  ok: boolean;
  durationMs: number;
  readOnly: boolean;
  resultSets: ResultSet[];
  error?: string;
  errorPosition?: number;
};

/* ------------------------------------------------------------------ */
/* Tokenizer-backed SQL statement & read-only analysis                 */
/* ------------------------------------------------------------------ */

export async function analyzeSql(text: string) {
  if (!env.ALLOW_SQL_CONSOLE) {
    throw new Error("SQL console is disabled on this server");
  }
  await requireRole("admin");
  const info = inspectSql(text);
  return {
    destructive: info.destructive,
    deleteAll: info.deleteAll,
    hasMultipleStatements: info.hasMultipleStatements,
    readOnlyViolation: info.readOnlyViolation,
  };
}

/* ------------------------------------------------------------------ */
/* runSql — the main entry point                                       */
/* ------------------------------------------------------------------ */

export async function runSql(input: {
  text: string;
  readOnly: boolean;
  confirmDestructive?: boolean;
}): Promise<SqlRunResult> {
  if (!env.ALLOW_SQL_CONSOLE) {
    throw new Error("SQL console is disabled on this server");
  }

  const user = await requireRole("admin");
  const text = input.text.trim();
  if (!text) throw new Error("Query is empty");

  const inspection = inspectSql(text);
  if (inspection.hasMultipleStatements || inspection.statements.length !== 1) {
    throw new Error(
      "Multiple SQL statements are not allowed. Submit one statement at a time.",
    );
  }
  const singleStatement = inspection.statements[0];

  if (
    !input.readOnly &&
    env.NODE_ENV === "production" &&
    process.env.ALLOW_SQL_WRITES !== "true"
  ) {
    throw new Error(
      "Write queries via SQL console are disabled in production (set ALLOW_SQL_WRITES=true to override).",
    );
  }

  if (input.readOnly && inspection.readOnlyViolation) {
    throw new Error(inspection.readOnlyViolation);
  }
  if (!input.readOnly && (inspection.destructive || inspection.deleteAll) && !input.confirmDestructive) {
    throw new Error("This query modifies or destroys data. Confirm to proceed.");
  }

  const start = Date.now();
  let result: SqlRunResult;

  try {
    result = await withConnection(async (client) => {
      await client.query("SET statement_timeout = '15s'");
      await client.query("SET lock_timeout = '3s'");

      if (input.readOnly) {
        await client.query("BEGIN TRANSACTION READ ONLY");
        try {
          const raw = await client.query(singleStatement);
          const sets = normalize(raw);
          // Always rollback — nothing persists
          await client.query("ROLLBACK");
          return {
            ok: true,
            durationMs: Date.now() - start,
            readOnly: true,
            resultSets: sets,
          };
        } catch (err) {
          await client.query("ROLLBACK").catch(() => {});
          throw err;
        }
      } else {
        await client.query("BEGIN");
        try {
          const raw = await client.query(singleStatement);
          const sets = normalize(raw);
          await client.query("COMMIT");
          return {
            ok: true,
            durationMs: Date.now() - start,
            readOnly: false,
            resultSets: sets,
          };
        } catch (err) {
          await client.query("ROLLBACK").catch(() => {});
          throw err;
        }
      }
    });
  } catch (err) {
    const anyErr = err as { message?: string; position?: string };
    result = {
      ok: false,
      durationMs: Date.now() - start,
      readOnly: input.readOnly,
      resultSets: [],
      error: anyErr.message ?? String(err),
      errorPosition: anyErr.position ? Number(anyErr.position) : undefined,
    };
  }

  // Audit every execution, success or failure
  await db.insert(auditLog).values({
    actorId: user.id,
    actorEmail: user.email,
    entity: "sql_console",
    entityId: "execute",
    action: result.ok ? "EXECUTE" : "EXECUTE_FAILED",
    changes: null,
    diff: {
      sql: { from: null, to: singleStatement.slice(0, 2000) },
      read_only: { from: null, to: input.readOnly },
      duration_ms: { from: null, to: result.durationMs },
      row_count: {
        from: null,
        to: result.resultSets.reduce((n, s) => n + s.rowCount, 0),
      },
      ...(result.error
        ? { error: { from: null, to: result.error.slice(0, 500) } }
        : {}),
    },
    rowPk: { id: "execute" },
  });

  return result;
}

function normalize(raw: unknown): ResultSet[] {
  // pg returns an array when the query contains multiple statements
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr.map((r: any) => ({
    command: String(r.command ?? "UNKNOWN"),
    rowCount: Number(r.rowCount ?? 0),
    rows: r.rows ?? [],
    columns: (r.fields ?? []).map((f: any) => f.name),
  }));
}

/* ------------------------------------------------------------------ */
/* Migration runner                                                    */
/* ------------------------------------------------------------------ */

export type MigrationFile = {
  name: string;
  applied: boolean;
  appliedAt: string | null;
  blockedReason: string | null;
};

const BASELINE_MIGRATION = "0000_orange_chamber.sql";
const BASELINE_REPLAY_WARNING =
  "The baseline schema already has objects in this database, but this migration is not recorded. Do not replay it; reconcile the migration history and schema first.";

async function hasExistingBaselineObjects(
  client: import("pg").PoolClient,
): Promise<boolean> {
  const { rows } = await client.query<{ baseline_objects_exist: boolean }>(`
    SELECT
      to_regclass('users') IS NOT NULL
      OR to_regclass('audit_log') IS NOT NULL
      OR to_regclass('audit_log_id_seq') IS NOT NULL
      OR to_regclass('survey_reports') IS NOT NULL AS baseline_objects_exist
  `);
  return rows[0]?.baseline_objects_exist === true;
}

export async function listMigrationStatus(): Promise<MigrationFile[]> {
  if (!env.ALLOW_SQL_CONSOLE) throw new Error("SQL console is disabled");
  await requireRole("admin");

  const dir = join(process.cwd(), "db", "migrations");
  const files = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()
    : [];

  const applied = new Map<string, string>();
  let baselineObjectsExist = false;
  await withConnection(async (client) => {
    try {
      const { rows } = await client.query<{ name: string; applied_at: Date | string }>(
        "SELECT name, applied_at FROM _migrations",
      );
      for (const row of rows) {
        applied.set(
          row.name,
          row.applied_at instanceof Date
            ? row.applied_at.toISOString()
            : row.applied_at,
        );
      }
    } catch (error) {
      if ((error as { code?: string }).code !== "42P01") throw error;
    }

    if (files.includes(BASELINE_MIGRATION) && !applied.has(BASELINE_MIGRATION)) {
      baselineObjectsExist = await hasExistingBaselineObjects(client);
    }
  });

  return files.map((name) => ({
    name,
    applied: applied.has(name),
    appliedAt: applied.get(name) ?? null,
    blockedReason:
      name === BASELINE_MIGRATION &&
      !applied.has(name) &&
      baselineObjectsExist
        ? BASELINE_REPLAY_WARNING
        : null,
  }));
}

export async function listMigrations(): Promise<MigrationFile[]> {
  if (!env.ALLOW_SQL_CONSOLE) throw new Error("SQL console is disabled");
  await requireRole("admin");
  try {
    const dir = join(process.cwd(), "db/migrations");
    const files = await readdir(dir);
    
    // Filter and sort .sql files
    const sqlFiles = files.filter((f) => f.endsWith(".sql")).sort();
    
    return sqlFiles.map((name) => ({
      name,
      applied: false, // Since we don't track applied status here, we default to false
      appliedAt: null,
      blockedReason: null,
    }));
  } catch (error) {
    console.error("Failed to read migrations folder", error);
    return [];
  }
}

export async function runPendingMigration(name: string) {
  if (!env.ALLOW_SQL_CONSOLE) throw new Error("SQL console is disabled");
  const user = await requireRole("admin");

  // Prevent path traversal
  if (!/^[a-zA-Z0-9_\-]+\.sql$/.test(name)) {
    throw new Error("Invalid migration filename");
  }

  const dir = join(process.cwd(), "db", "migrations");
  const file = join(dir, name);
  if (!existsSync(file)) throw new Error(`Migration ${name} not found`);

  const body = readFileSync(file, "utf8");

  const start = Date.now();
  try {
    await withConnection(async (client) => {
      const { rows: alreadyApplied } = await client.query<{
        migration_exists: boolean;
      }>(
        "SELECT EXISTS (SELECT 1 FROM _migrations WHERE name = $1) AS migration_exists",
        [name],
      );
      if (alreadyApplied[0]?.migration_exists) {
        throw new Error(`Migration ${name} is already recorded as applied.`);
      }

      if (name === BASELINE_MIGRATION) {
        if (await hasExistingBaselineObjects(client)) {
          throw new Error(BASELINE_REPLAY_WARNING);
        }
      }

      await client.query("BEGIN");
      try {
        await client.query(body);
        await client.query(
          "INSERT INTO _migrations(name) VALUES ($1) ON CONFLICT (name) DO NOTHING",
          [name],
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      }
    });
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Migration failed.";
    await db.insert(auditLog).values({
      actorId: user.id,
      actorEmail: user.email,
      entity: "sql_migration",
      entityId: name,
      action: "FAILED",
      diff: {
        error: { from: null, to: errorMessage.slice(0, 500) },
      },
      rowPk: { id: name },
    });
    return {
      ok: false as const,
      error: errorMessage,
    };
  }

  await db.insert(auditLog).values({
    actorId: user.id,
    actorEmail: user.email,
    entity: "sql_migration",
    entityId: name,
    action: "APPLIED",
    diff: {
      duration_ms: { from: null, to: Date.now() - start },
    },
    rowPk: { id: name },
  });

  revalidatePath("/admin/sql");
  return { ok: true as const };
}