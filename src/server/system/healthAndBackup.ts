import "server-only";
import os from "node:os";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { db, isUsingMockDb, pool, schema } from "~db/index";
import { exportMockStoreSnapshot, restoreMockStoreSnapshot } from "~db/mock";
import { env } from "@/lib/env";
import {
  formatErrorDetails,
  recordErrorLog,
} from "@/lib/system/errorLog";
import { queryErrorLogSummary } from "@/server/system/errorPersistence";
import {
  AwashBackupSchema,
  type AwashBackupPayload,
  type SystemHealthSnapshot,
  type TableCounts,
} from "@/lib/system/types";

function toMb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

function parseDateOrNull(val: unknown): Date | null {
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === "string" && val.trim().length > 0) {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function parseDateOrNow(val: unknown): Date {
  return parseDateOrNull(val) ?? new Date();
}

export async function getSystemHealth(): Promise<SystemHealthSnapshot> {
  const checkedAt = new Date().toISOString();
  const configured = Boolean(env.DATABASE_URL);
  const t0 = performance.now();

  let dbStatus: "up" | "fallback" | "down" = isUsingMockDb() ? "fallback" : "up";
  let postgresVersion: string | null = null;
  let databaseSizeBytes: number | null = null;
  let migrationsApplied: number | null = null;

  if (!isUsingMockDb()) {
    try {
      await db.execute(sql`SELECT 1`);
      if (isUsingMockDb()) {
        dbStatus = "fallback";
      } else {
        try {
          const verRes = await pool.query<{ version: string }>("SELECT version()");
          postgresVersion = verRes.rows[0]?.version?.split(",")[0] ?? null;
        } catch {
          postgresVersion = null;
        }
        try {
          const sizeRes = await pool.query<{ bytes: string }>(
            "SELECT pg_database_size(current_database())::text AS bytes",
          );
          databaseSizeBytes = Number(sizeRes.rows[0]?.bytes ?? 0) || null;
        } catch {
          databaseSizeBytes = null;
        }
        try {
          const migRes = await pool.query<{ count: number }>(
            "SELECT count(*)::int AS count FROM _migrations",
          );
          migrationsApplied = migRes.rows[0]?.count ?? null;
        } catch {
          migrationsApplied = null;
        }
      }
    } catch (err) {
      dbStatus = isUsingMockDb() ? "fallback" : "down";
      const details = formatErrorDetails(err);
      recordErrorLog({
        level: "error",
        source: "health-check",
        message: `Health ping failed: ${details.message}`,
        stack: details.stack,
      });
    }
  } else {
    dbStatus = "fallback";
  }

  const latencyMs = Math.max(0, Math.round((performance.now() - t0) * 10) / 10);

  let counts: TableCounts = {
    languages: 0,
    branches: 0,
    users: 0,
    parts: 0,
    part_translations: 0,
    report_counters: 0,
    survey_reports: 0,
    report_items: 0,
    audit_log: 0,
  };

  let breakdown = {
    activeUsers: 0,
    activeBranches: 0,
    activeParts: 0,
    finalizedReports: 0,
    draftReports: 0,
    voidReports: 0,
  };

  if (isUsingMockDb()) {
    const snap = exportMockStoreSnapshot();
    counts = {
      languages: snap.languages.length,
      branches: snap.branches.length,
      users: snap.users.length,
      parts: snap.parts.length,
      part_translations: snap.part_translations.length,
      report_counters: snap.report_counters.length,
      survey_reports: snap.survey_reports.length,
      report_items: snap.report_items.length,
      audit_log: snap.audit_log.length,
    };
    breakdown = {
      activeUsers: snap.users.filter((u) => u.isActive === true).length,
      activeBranches: snap.branches.filter((b) => b.isActive === true).length,
      activeParts: snap.parts.filter((p) => p.isActive === true).length,
      finalizedReports: snap.survey_reports.filter((r) => r.status === "finalized").length,
      draftReports: snap.survey_reports.filter((r) => r.status === "draft").length,
      voidReports: snap.survey_reports.filter((r) => r.status === "void").length,
    };
  } else {
    const [
      langRows,
      branchRows,
      userRows,
      partRows,
      ptRows,
      counterRows,
      reportRows,
      itemRows,
      auditRows,
    ] = await Promise.all([
      pool.query<{ c: number }>("SELECT count(*)::int AS c FROM languages"),
      pool.query<{ total: number; active: number }>(
        "SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active)::int AS active FROM branches",
      ),
      pool.query<{ total: number; active: number }>(
        "SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active)::int AS active FROM users",
      ),
      pool.query<{ total: number; active: number }>(
        "SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active)::int AS active FROM parts",
      ),
      pool.query<{ c: number }>("SELECT count(*)::int AS c FROM part_translations"),
      pool.query<{ c: number }>("SELECT count(*)::int AS c FROM report_counters"),
      pool.query<{ total: number; fin: number; dr: number; vd: number }>(
        `SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE status = 'finalized')::int AS fin,
          count(*) FILTER (WHERE status = 'draft')::int AS dr,
          count(*) FILTER (WHERE status = 'void')::int AS vd
        FROM survey_reports`,
      ),
      pool.query<{ c: number }>("SELECT count(*)::int AS c FROM report_items"),
      pool.query<{ c: number }>("SELECT count(*)::int AS c FROM audit_log"),
    ]);

    counts = {
      languages: langRows.rows[0]?.c ?? 0,
      branches: branchRows.rows[0]?.total ?? 0,
      users: userRows.rows[0]?.total ?? 0,
      parts: partRows.rows[0]?.total ?? 0,
      part_translations: ptRows.rows[0]?.c ?? 0,
      report_counters: counterRows.rows[0]?.c ?? 0,
      survey_reports: reportRows.rows[0]?.total ?? 0,
      report_items: itemRows.rows[0]?.c ?? 0,
      audit_log: auditRows.rows[0]?.c ?? 0,
    };
    breakdown = {
      activeUsers: userRows.rows[0]?.active ?? 0,
      activeBranches: branchRows.rows[0]?.active ?? 0,
      activeParts: partRows.rows[0]?.active ?? 0,
      finalizedReports: reportRows.rows[0]?.fin ?? 0,
      draftReports: reportRows.rows[0]?.dr ?? 0,
      voidReports: reportRows.rows[0]?.vd ?? 0,
    };
  }

  const mem = process.memoryUsage();
  const checks = {
    authSecretCustom: env.AUTH_SECRET_IS_CUSTOM,
    sqlConsoleEnabled: env.ALLOW_SQL_CONSOLE,
    ethiopicFontPresent: existsSync(
      join(process.cwd(), "public", "fonts", "NotoSansEthiopic-Regular.ttf"),
    ),
    logoPresent: existsSync(join(process.cwd(), "public", "logo.jpg")),
    stampPresent: existsSync(join(process.cwd(), "public", "stamp.png")),
  };

  const errors = await queryErrorLogSummary();
  const isDegraded =
    dbStatus === "down" ||
    !checks.ethiopicFontPresent ||
    !checks.logoPresent ||
    errors.errorCount > 0;

  return {
    status: isDegraded ? "degraded" : "healthy",
    checkedAt,
    database: {
      mode: isUsingMockDb() ? "mock" : "postgresql",
      status: dbStatus,
      configured,
      latencyMs,
      postgresVersion,
      databaseSizeBytes,
      migrationsApplied,
    },
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      pid: process.pid,
      uptimeSeconds: Math.round(process.uptime()),
      memory: {
        rssMb: toMb(mem.rss),
        heapUsedMb: toMb(mem.heapUsed),
        heapTotalMb: toMb(mem.heapTotal),
        externalMb: toMb(mem.external),
      },
      host: {
        cpuCount: os.cpus().length,
        totalMemMb: toMb(os.totalmem()),
        freeMemMb: toMb(os.freemem()),
        loadAvg1m: Math.round((os.loadavg()[0] ?? 0) * 100) / 100,
      },
    },
    checks,
    counts,
    breakdown,
    errors,
  };
}

export async function createDatabaseBackup(actor: {
  id: string;
  email: string;
}): Promise<{ filename: string; payload: AwashBackupPayload }> {
  const now = new Date();
  const stamp = now
    .toISOString()
    .replace(/[:]/g, "")
    .replace(/\.\d+Z$/, "")
    .replace("T", "_");
  const filename = `awash-survey-backup-${stamp}.json`;

  let tables: AwashBackupPayload["tables"];
  if (isUsingMockDb()) {
    tables = exportMockStoreSnapshot();
  } else {
    const [
      languages,
      branches,
      users,
      parts,
      part_translations,
      report_counters,
      survey_reports,
      report_items,
      audit_log,
      report_photos,
      report_revisions,
      app_settings,
    ] = await Promise.all([
      db.select().from(schema.languages),
      db.select().from(schema.branches),
      db.select().from(schema.users),
      db.select().from(schema.parts),
      db.select().from(schema.partTranslations),
      db.select().from(schema.reportCounters),
      db.select().from(schema.surveyReports),
      db.select().from(schema.reportItems),
      db.select().from(schema.auditLog),
      db.select().from(schema.reportPhotos),
      db.select().from(schema.reportRevisions),
      db.select().from(schema.appSettings),
    ]);

    tables = JSON.parse(
      JSON.stringify({
        languages,
        branches,
        users,
        parts,
        part_translations,
        report_counters,
        survey_reports,
        report_items,
        audit_log,
        report_photos: report_photos.map(({ dataBytes, ...photo }) => ({
          ...photo,
          dataBase64: dataBytes ? Buffer.from(dataBytes).toString("base64") : null,
        })),
        report_revisions,
        app_settings,
      }),
    );
  }

  const counts = {
    languages: tables.languages.length,
    branches: tables.branches.length,
    users: tables.users.length,
    parts: tables.parts.length,
    part_translations: tables.part_translations.length,
    report_counters: tables.report_counters.length,
    survey_reports: tables.survey_reports.length,
    report_items: tables.report_items.length,
    audit_log: tables.audit_log.length,
  };

  try {
    await db.insert(schema.auditLog).values({
      actorId: actor.id,
      actorEmail: actor.email,
      entity: "system_backup",
      entityId: filename,
      action: "BACKUP_EXPORT",
      changes: { filename, counts },
      diff: null,
      rowPk: { id: filename },
      requestId: null,
    });
  } catch {
    // Non-fatal if audit insertion fails during export
  }

  const payload: AwashBackupPayload = {
    format: "awash-survey-backup",
    version: 1,
    createdAt: now.toISOString(),
    createdBy: { id: actor.id, email: actor.email },
    sourceMode: isUsingMockDb() ? "mock" : "postgresql",
    counts,
    tables,
  };

  return { filename, payload };
}

export async function restoreDatabaseBackup(
  rawInput: unknown,
  actor: { id: string; email: string },
): Promise<{
  restoredAt: string;
  mode: "postgresql" | "mock";
  counts: TableCounts;
}> {
  const parsed = AwashBackupSchema.safeParse(rawInput);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(
      `Invalid backup file format: ${issue?.path.join(".") || "root"} — ${issue?.message ?? "validation failed"}`,
    );
  }

  const backup = parsed.data;
  const { tables } = backup;

  const hasAdmin = tables.users.some(
    (u) => u.role === "admin" && u.isActive !== false,
  );
  if (!hasAdmin) {
    throw new Error(
      "Backup rejected: at least one active administrator account is required to prevent system lockout.",
    );
  }

  if (tables.languages.length === 0) {
    throw new Error("Backup rejected: languages table cannot be empty.");
  }

  if (isUsingMockDb()) {
    restoreMockStoreSnapshot(tables);
    await db.insert(schema.auditLog).values({
      actorId: actor.id,
      actorEmail: actor.email,
      entity: "system_backup",
      entityId: backup.createdAt,
      action: "BACKUP_RESTORE",
      changes: {
        backupCreatedAt: backup.createdAt,
        sourceMode: backup.sourceMode ?? "unknown",
        counts: {
          branches: tables.branches.length,
          users: tables.users.length,
          parts: tables.parts.length,
          survey_reports: tables.survey_reports.length,
          report_items: tables.report_items.length,
        },
      },
      diff: null,
      rowPk: null,
      requestId: null,
    });

    return {
      restoredAt: new Date().toISOString(),
      mode: "mock",
      counts: {
        languages: tables.languages.length,
        branches: tables.branches.length,
        users: tables.users.length,
        parts: tables.parts.length,
        part_translations: tables.part_translations.length,
        report_counters: tables.report_counters.length,
        survey_reports: tables.survey_reports.length,
        report_items: tables.report_items.length,
        audit_log: tables.audit_log.length + 1,
      },
    };
  }

  // Real PostgreSQL transactional restore (handles identity columns + FK dependencies)
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('app.user_id', $1, true), set_config('app.user_email', $2, true)",
      [actor.id, actor.email],
    );
    // lets the item guard accept rows that belong to finalized reports
    await client.query("SELECT set_config('app.restoring', 'on', true)");

    // TRUNCATE ... CASCADE empties these too: refuse a file that cannot refill them
    for (const name of ["report_photos", "report_revisions", "app_settings"] as const) {
      if (tables[name]) continue;
      const { rows } = await client.query(`SELECT 1 FROM ${name} LIMIT 1`);
      if (rows.length > 0) {
        throw new Error(
          `Backup rejected: the file has no ${name} section and restoring it would erase that data.`,
        );
      }
    }

    await client.query(
      `TRUNCATE TABLE
        audit_log,
        report_items,
        survey_reports,
        report_counters,
        part_translations,
        parts,
        users,
        branches,
        languages
      RESTART IDENTITY CASCADE`,
    );

    for (const r of tables.languages) {
      await client.query(
        `INSERT INTO languages (code, name, native_name, is_active, sort_order)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          String(r.code),
          String(r.name),
          String(r.nativeName ?? r.native_name ?? r.name),
          r.isActive ?? r.is_active ?? true,
          Number(r.sortOrder ?? r.sort_order ?? 0),
        ],
      );
    }

    for (const r of tables.branches) {
      await client.query(
        `INSERT INTO branches (id, code, names, is_active, created_at)
         OVERRIDING SYSTEM VALUE
         VALUES ($1, $2, $3::jsonb, $4, $5)`,
        [
          Number(r.id),
          String(r.code),
          JSON.stringify(r.names ?? {}),
          r.isActive ?? r.is_active ?? true,
          parseDateOrNow(r.createdAt ?? r.created_at),
        ],
      );
    }

    for (const r of tables.users) {
      await client.query(
        `INSERT INTO users (
          id, username, email, password_hash, full_name, phone, role,
          branch_id, preferred_lang, is_active, must_change_password, last_login_at, created_at,
          branch_scope, token_version
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          String(r.id),
          String(r.username),
          String(r.email),
          String(r.passwordHash ?? r.password_hash),
          String(r.fullName ?? r.full_name),
          r.phone ?? null,
          String(r.role ?? "surveyor"),
          r.branchId ?? r.branch_id ?? null,
          String(r.preferredLang ?? r.preferred_lang ?? "am"),
          r.isActive ?? r.is_active ?? true,
          r.mustChangePassword ?? r.must_change_password ?? false,
          parseDateOrNull(r.lastLoginAt ?? r.last_login_at),
          parseDateOrNow(r.createdAt ?? r.created_at),
          String(r.branchScope ?? r.branch_scope ?? "all"),
          // bumped so that sessions issued before the restore stop working
          Number(r.tokenVersion ?? r.token_version ?? 0) + 1,
        ],
      );
    }

    for (const r of tables.parts) {
      await client.query(
        `INSERT INTO parts (
          id, code, source, is_active, usage_count, search_text, created_by, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          String(r.id),
          r.code ?? null,
          String(r.source ?? "admin"),
          r.isActive ?? r.is_active ?? true,
          Number(r.usageCount ?? r.usage_count ?? 0),
          String(r.searchText ?? r.search_text ?? ""),
          r.createdBy ?? r.created_by ?? null,
          parseDateOrNow(r.createdAt ?? r.created_at),
          parseDateOrNow(r.updatedAt ?? r.updated_at),
        ],
      );
    }

    for (const r of tables.part_translations) {
      await client.query(
        `INSERT INTO part_translations (id, part_id, lang, name)
         OVERRIDING SYSTEM VALUE
         VALUES ($1, $2, $3, $4)`,
        [
          Number(r.id),
          String(r.partId ?? r.part_id),
          String(r.lang),
          String(r.name),
        ],
      );
    }

    for (const r of tables.report_counters) {
      await client.query(
        `INSERT INTO report_counters (branch_id, year, last_no)
         VALUES ($1, $2, $3)`,
        [
          Number(r.branchId ?? r.branch_id),
          Number(r.year),
          Number(r.lastNo ?? r.last_no ?? 0),
        ],
      );
    }

    for (const r of tables.survey_reports) {
      await client.query(
        `INSERT INTO survey_reports (
          id, report_no, claim_ref, status, branch_id, surveyor_id, coverage, report_date,
          vehicle_type, plate_no, manufacture_year, engine_no, chassis_no, model, print_lang,
          remarks, revision_of, revision_no, finalized_at, finalized_by, void_reason, created_at, updated_at,
          version
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21, $22, $23, $24
        )`,
        [
          String(r.id),
          r.reportNo ?? r.report_no ?? null,
          r.claimRef ?? r.claim_ref ?? null,
          String(r.status ?? "draft"),
          Number(r.branchId ?? r.branch_id),
          String(r.surveyorId ?? r.surveyor_id),
          r.coverage ?? null,
          String(r.reportDate ?? r.report_date ?? new Date().toISOString().slice(0, 10)).slice(0, 10),
          r.vehicleType ?? r.vehicle_type ?? null,
          r.plateNo ?? r.plate_no ?? null,
          r.manufactureYear ?? r.manufacture_year ?? null,
          r.engineNo ?? r.engine_no ?? null,
          r.chassisNo ?? r.chassis_no ?? null,
          r.model ?? null,
          String(r.printLang ?? r.print_lang ?? "am"),
          r.remarks ?? null,
          r.revisionOf ?? r.revision_of ?? null,
          Number(r.revisionNo ?? r.revision_no ?? 0),
          parseDateOrNull(r.finalizedAt ?? r.finalized_at),
          r.finalizedBy ?? r.finalized_by ?? null,
          r.voidReason ?? r.void_reason ?? null,
          parseDateOrNow(r.createdAt ?? r.created_at),
          parseDateOrNow(r.updatedAt ?? r.updated_at),
          Number(r.version ?? 1),
        ],
      );
    }

    // Hand-built databases had no foreign key here, so items of discarded drafts
    // can be in the file. They belong to no report and cannot be inserted.
    const reportIds = new Set(tables.survey_reports.map((r) => String(r.id)));
    for (const r of tables.report_items) {
      if (!reportIds.has(String(r.reportId ?? r.report_id))) continue;
      await client.query(
        `INSERT INTO report_items (
          id, report_id, action, position, part_id, names, is_recovery,
          condition, origin, quantity, remark, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12)`,
        [
          String(r.id),
          String(r.reportId ?? r.report_id),
          String(r.action),
          Number(r.position),
          r.partId ?? r.part_id ?? null,
          JSON.stringify(r.names ?? {}),
          Boolean(r.isRecovery ?? r.is_recovery ?? false),
          r.condition ?? null,
          r.origin ?? null,
          Number(r.quantity ?? 1),
          r.remark ?? null,
          parseDateOrNow(r.createdAt ?? r.created_at),
        ],
      );
    }

    for (const r of tables.report_photos ?? []) {
      await client.query(
        `INSERT INTO report_photos (
          id, report_id, category, caption, mime_type, file_name, size_bytes,
          data_bytes, uploaded_by, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          String(r.id),
          String(r.reportId),
          String(r.category),
          r.caption ?? null,
          String(r.mimeType),
          String(r.fileName),
          Number(r.sizeBytes),
          r.dataBase64 ? Buffer.from(String(r.dataBase64), "base64") : null,
          r.uploadedBy ?? null,
          parseDateOrNow(r.createdAt),
        ],
      );
    }

    for (const r of tables.report_revisions ?? []) {
      await client.query(
        `INSERT INTO report_revisions (
          id, report_id, revision_no, report_no, reason, reopened_by, reopened_at, snapshot
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
        [
          String(r.id),
          String(r.reportId),
          Number(r.revisionNo),
          r.reportNo ?? null,
          r.reason ?? null,
          r.reopenedBy ?? null,
          parseDateOrNow(r.reopenedAt),
          JSON.stringify(r.snapshot ?? {}),
        ],
      );
    }

    for (const r of tables.app_settings ?? []) {
      await client.query(
        `INSERT INTO app_settings (key, value, updated_by, updated_at)
         VALUES ($1, $2::jsonb, $3, $4)`,
        [String(r.key), JSON.stringify(r.value ?? {}), r.updatedBy ?? null, parseDateOrNow(r.updatedAt)],
      );
    }

    // the inserts above fired the audit triggers; drop those rows so the
    // backed-up history can be loaded with its original ids
    await client.query("DELETE FROM audit_log");

    for (const r of tables.audit_log) {
      await client.query(
        `INSERT INTO audit_log (
          id, at, actor_id, actor_email, entity, entity_id, action, changes, diff, row_pk, request_id
        ) OVERRIDING SYSTEM VALUE
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11)`,
        [
          Number(r.id),
          parseDateOrNow(r.at),
          r.actorId ?? r.actor_id ?? null,
          r.actorEmail ?? r.actor_email ?? null,
          String(r.entity),
          String(r.entityId ?? r.entity_id),
          String(r.action),
          r.changes != null ? JSON.stringify(r.changes) : null,
          r.diff != null ? JSON.stringify(r.diff) : null,
          (r.rowPk ?? r.row_pk) != null ? JSON.stringify(r.rowPk ?? r.row_pk) : null,
          r.requestId ?? r.request_id ?? null,
        ],
      );
    }

    await client.query(
      "SELECT setval(pg_get_serial_sequence('branches', 'id'), COALESCE((SELECT MAX(id) FROM branches), 0) + 1, false)",
    );
    await client.query(
      "SELECT setval(pg_get_serial_sequence('part_translations', 'id'), COALESCE((SELECT MAX(id) FROM part_translations), 0) + 1, false)",
    );
    await client.query(
      "SELECT setval(pg_get_serial_sequence('audit_log', 'id'), COALESCE((SELECT MAX(id) FROM audit_log), 0) + 1, false)",
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    const details = formatErrorDetails(err);
    recordErrorLog({
      level: "error",
      source: "backup:restore",
      message: `PostgreSQL restore failed: ${details.message}`,
      stack: details.stack,
      userId: actor.id,
      userEmail: actor.email,
    });
    throw err;
  } finally {
    client.release();
  }

  try {
    await db.insert(schema.auditLog).values({
      actorId: actor.id,
      actorEmail: actor.email,
      entity: "system_backup",
      entityId: backup.createdAt,
      action: "BACKUP_RESTORE",
      changes: {
        backupCreatedAt: backup.createdAt,
        sourceMode: backup.sourceMode ?? "unknown",
        counts: {
          branches: tables.branches.length,
          users: tables.users.length,
          parts: tables.parts.length,
          survey_reports: tables.survey_reports.length,
          report_items: tables.report_items.length,
        },
      },
      diff: null,
      rowPk: null,
      requestId: null,
    });
  } catch {
    // non-fatal after commit
  }

  return {
    restoredAt: new Date().toISOString(),
    mode: "postgresql",
    counts: {
      languages: tables.languages.length,
      branches: tables.branches.length,
      users: tables.users.length,
      parts: tables.parts.length,
      part_translations: tables.part_translations.length,
      report_counters: tables.report_counters.length,
      survey_reports: tables.survey_reports.length,
      report_items: tables.report_items.length,
      audit_log: tables.audit_log.length + 1,
    },
  };
}
