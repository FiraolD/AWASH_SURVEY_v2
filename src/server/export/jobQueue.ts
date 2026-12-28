import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { isUsingMockDb, pool } from "~db/index";
import { buildFinalizedReportsWorkbook, type ExcelExportMeta } from "@/lib/export/reportsExcel";
import { EXPORT_LIMITS } from "@/lib/export/limits";
import { formatErrorDetails, recordErrorLog } from "@/lib/system/errorLog";
import { FinalizedReportsExportPdf } from "@/pdf/FinalizedReportsExportPdf";
import type { ExportFilters, ExportResult } from "@/server/queries/reports";

export type ExportJobStatus = "queued" | "running" | "ready" | "failed";

export interface ExportJobRecord {
  id: string;
  userId: string;
  format: "xlsx" | "pdf";
  status: ExportJobStatus;
  totalReports: number;
  filename: string;
  mimeType: string;
  bytes: Uint8Array | null;
  error: string | null;
  createdAt: number;
  completedAt: number | null;
}

const g = globalThis as unknown as { __awashExportJobs?: Map<string, ExportJobRecord> };

function getJobStore(): Map<string, ExportJobRecord> {
  if (!g.__awashExportJobs) {
    g.__awashExportJobs = new Map();
  }
  return g.__awashExportJobs;
}

function pruneExpiredMemoryJobs(store: Map<string, ExportJobRecord>) {
  const now = Date.now();
  for (const [id, job] of store.entries()) {
    if (now - job.createdAt > EXPORT_LIMITS.JOB_TTL_MS) {
      store.delete(id);
    }
  }
  while (store.size >= EXPORT_LIMITS.MAX_STORED_JOBS) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

const STALE_JOB_TIMEOUT_MS = 5 * 60 * 1000;
const STALE_JOB_ERROR = "Export job timed out before completion.";

async function persistInitialJob(job: ExportJobRecord, expiresAt: Date): Promise<boolean> {
  if (isUsingMockDb()) return false;
  try {
    await pool.query("DELETE FROM export_jobs WHERE expires_at < now()");
    await pool.query(
      `UPDATE export_jobs
       SET status = 'failed',
           error = COALESCE(error, $1),
           completed_at = COALESCE(completed_at, now())
       WHERE status IN ('queued', 'running')
         AND created_at < now() - interval '5 minutes'`,
      [STALE_JOB_ERROR],
    );
    await pool.query(
      `INSERT INTO export_jobs (
        id, user_id, format, status, total_reports, filename, mime_type, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        job.id,
        job.userId,
        job.format,
        job.status,
        job.totalReports,
        job.filename,
        job.mimeType,
        expiresAt,
      ],
    );
    return true;
  } catch {
    return false;
  }
}

async function updatePersistedJob(job: ExportJobRecord): Promise<void> {
  if (isUsingMockDb()) return;
  try {
    await pool.query(
      `UPDATE export_jobs
       SET status = $2,
           payload_bytes = $3,
           error = $4,
           completed_at = $5
       WHERE id = $1`,
      [
        job.id,
        job.status,
        job.bytes ? Buffer.from(job.bytes) : null,
        job.error,
        job.completedAt ? new Date(job.completedAt) : null,
      ],
    );
  } catch {
    // Non-fatal: in-memory cache still retains current-instance state
  }
}

function runAfterResponse(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    // no request scope (tests, scripts)
    setTimeout(task, 15);
  }
}

export async function createExportJob(params: {
  userId: string;
  format: "xlsx" | "pdf";
  filename: string;
  data: ExportResult;
  filters: ExportFilters;
  meta: ExcelExportMeta;
}): Promise<ExportJobRecord> {
  const store = getJobStore();
  pruneExpiredMemoryJobs(store);

  const id = randomUUID();
  const createdAt = Date.now();
  const expiresAt = new Date(createdAt + EXPORT_LIMITS.JOB_TTL_MS);
  const mimeType =
    params.format === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  const job: ExportJobRecord = {
    id,
    userId: params.userId,
    format: params.format,
    status: "queued",
    totalReports: params.data.rows.length,
    filename: params.filename,
    mimeType,
    bytes: null,
    error: null,
    createdAt,
    completedAt: null,
  };

  store.set(id, job);
  const persistedInDb = await persistInitialJob(job, expiresAt);

  // Generate after the 202 is sent; after() keeps serverless functions alive until done
  runAfterResponse(async () => {
    job.status = "running";
    if (persistedInDb) await updatePersistedJob(job);

    try {
      if (params.format === "pdf") {
        const buffer = await renderToBuffer(
          FinalizedReportsExportPdf({
            data: params.data,
            filters: params.filters,
            locale: params.meta.locale,
            exportedBy: params.meta.exportedBy,
            exportedAt: params.meta.exportedAt,
            exportedDate: params.meta.exportedDate,
            exportedTime: params.meta.exportedTime,
            filterLabels: params.meta.filterLabels,
          }),
        );
        job.bytes = new Uint8Array(buffer);
      } else {
        job.bytes = buildFinalizedReportsWorkbook(
          params.data,
          params.filters,
          params.meta,
        );
      }
      job.status = "ready";
      job.completedAt = Date.now();
      if (persistedInDb) await updatePersistedJob(job);
    } catch (err) {
      const details = formatErrorDetails(err);
      job.status = "failed";
      job.error = details.message;
      job.completedAt = Date.now();
      if (persistedInDb) await updatePersistedJob(job);
      recordErrorLog({
        level: "error",
        source: "export-job",
        message: `Async ${params.format.toUpperCase()} export failed: ${details.message}`,
        stack: details.stack,
        userId: params.userId,
      });
    }
  });

  return job;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getExportJobForUser(
  jobId: string,
  userId: string,
  includePayload = true,
): Promise<ExportJobRecord | null> {
  if (!UUID_RE.test(jobId)) return null;

  if (!isUsingMockDb()) {
    try {
      const cols = includePayload
        ? "id, user_id, format, status, total_reports, filename, mime_type, payload_bytes, error, created_at, completed_at"
        : "id, user_id, format, status, total_reports, filename, mime_type, NULL::bytea AS payload_bytes, error, created_at, completed_at";
      const { rows } = await pool.query<{
        id: string;
        user_id: string;
        format: "xlsx" | "pdf";
        status: ExportJobStatus;
        total_reports: number;
        filename: string;
        mime_type: string;
        payload_bytes: Buffer | null;
        error: string | null;
        created_at: Date;
        completed_at: Date | null;
      }>(
        `SELECT ${cols}
         FROM export_jobs
         WHERE id = $1 AND user_id = $2 AND expires_at >= now()
         LIMIT 1`,
        [jobId, userId],
      );
      const r = rows[0];
      if (r) {
        const createdAt = new Date(r.created_at).getTime();
        if (
          (r.status === "queued" || r.status === "running") &&
          Date.now() - createdAt > STALE_JOB_TIMEOUT_MS
        ) {
          const completedAt = Date.now();
          await pool
            .query(
              `UPDATE export_jobs
               SET status = 'failed', error = $2, completed_at = $3
               WHERE id = $1 AND status IN ('queued', 'running')`,
              [r.id, STALE_JOB_ERROR, new Date(completedAt)],
            )
            .catch(() => {});
          return {
            id: r.id,
            userId: r.user_id,
            format: r.format,
            status: "failed",
            totalReports: Number(r.total_reports ?? 0),
            filename: r.filename,
            mimeType: r.mime_type,
            bytes: null,
            error: STALE_JOB_ERROR,
            createdAt,
            completedAt,
          };
        }
        return {
          id: r.id,
          userId: r.user_id,
          format: r.format,
          status: r.status,
          totalReports: Number(r.total_reports ?? 0),
          filename: r.filename,
          mimeType: r.mime_type,
          bytes: r.payload_bytes ? new Uint8Array(r.payload_bytes) : null,
          error: r.error,
          createdAt,
          completedAt: r.completed_at ? new Date(r.completed_at).getTime() : null,
        };
      }
    } catch {
      // Fallback to in-memory store if export_jobs table is not yet migrated
    }
  }

  const store = getJobStore();
  pruneExpiredMemoryJobs(store);
  const job = store.get(jobId);
  if (!job || job.userId !== userId) return null;
  if (
    (job.status === "queued" || job.status === "running") &&
    Date.now() - job.createdAt > STALE_JOB_TIMEOUT_MS
  ) {
    job.status = "failed";
    job.error = STALE_JOB_ERROR;
    job.completedAt = Date.now();
  }
  return job;
}
