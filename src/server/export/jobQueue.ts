import "server-only";
import { randomUUID } from "node:crypto";
import { renderToBuffer } from "@react-pdf/renderer";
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

function pruneExpiredJobs(store: Map<string, ExportJobRecord>) {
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

export function createExportJob(params: {
  userId: string;
  format: "xlsx" | "pdf";
  filename: string;
  data: ExportResult;
  filters: ExportFilters;
  meta: ExcelExportMeta;
}): ExportJobRecord {
  const store = getJobStore();
  pruneExpiredJobs(store);

  const id = randomUUID();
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
    createdAt: Date.now(),
    completedAt: null,
  };

  store.set(id, job);

  // Schedule generation asynchronously on next tick so POST returns 202 promptly
  setTimeout(async () => {
    job.status = "running";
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
    } catch (err) {
      const details = formatErrorDetails(err);
      job.status = "failed";
      job.error = details.message;
      job.completedAt = Date.now();
      recordErrorLog({
        level: "error",
        source: "export-job",
        message: `Async ${params.format.toUpperCase()} export failed: ${details.message}`,
        stack: details.stack,
        userId: params.userId,
      });
    }
  }, 15);

  return job;
}

export function getExportJobForUser(
  jobId: string,
  userId: string,
): ExportJobRecord | null {
  const store = getJobStore();
  pruneExpiredJobs(store);
  const job = store.get(jobId);
  if (!job || job.userId !== userId) return null;
  return job;
}
