import { z } from "zod";
import type { ErrorLogEntry, ErrorLogSummary } from "./errorLog";

export interface TableCounts {
  languages: number;
  branches: number;
  users: number;
  parts: number;
  part_translations: number;
  report_counters: number;
  survey_reports: number;
  report_items: number;
  audit_log: number;
}

export interface SystemHealthSnapshot {
  status: "healthy" | "degraded";
  checkedAt: string;
  database: {
    mode: "postgresql" | "mock";
    status: "up" | "fallback" | "down";
    configured: boolean;
    latencyMs: number;
    postgresVersion: string | null;
    databaseSizeBytes: number | null;
    migrationsApplied: number | null;
  };
  runtime: {
    nodeVersion: string;
    platform: string;
    arch: string;
    pid: number;
    uptimeSeconds: number;
    memory: {
      rssMb: number;
      heapUsedMb: number;
      heapTotalMb: number;
      externalMb: number;
    };
    host: {
      cpuCount: number;
      totalMemMb: number;
      freeMemMb: number;
      loadAvg1m: number;
    };
  };
  checks: {
    authSecretCustom: boolean;
    sqlConsoleEnabled: boolean;
    ethiopicFontPresent: boolean;
    logoPresent: boolean;
    stampPresent: boolean;
  };
  counts: TableCounts;
  breakdown: {
    activeUsers: number;
    activeBranches: number;
    activeParts: number;
    finalizedReports: number;
    draftReports: number;
    voidReports: number;
  };
  errors: ErrorLogSummary;
}

export interface SystemOverviewResponse {
  health: SystemHealthSnapshot;
  errorSummary: ErrorLogSummary;
  errors: ErrorLogEntry[];
}

/** Largest in-app backup file the restore page accepts. */
export const MAX_BACKUP_UPLOAD_MB = 200;

export const BackupTablesSchema = z.object({
  languages: z.array(z.record(z.string(), z.any())),
  branches: z.array(z.record(z.string(), z.any())),
  users: z.array(z.record(z.string(), z.any())),
  parts: z.array(z.record(z.string(), z.any())),
  part_translations: z.array(z.record(z.string(), z.any())),
  report_counters: z.array(z.record(z.string(), z.any())),
  survey_reports: z.array(z.record(z.string(), z.any())),
  report_items: z.array(z.record(z.string(), z.any())),
  audit_log: z.array(z.record(z.string(), z.any())),
  // optional so that older backup files still parse
  report_photos: z.array(z.record(z.string(), z.any())).optional(),
  report_revisions: z.array(z.record(z.string(), z.any())).optional(),
  app_settings: z.array(z.record(z.string(), z.any())).optional(),
});

export const AwashBackupSchema = z.object({
  format: z.literal("awash-survey-backup"),
  version: z.literal(1),
  createdAt: z.string().min(1),
  createdBy: z
    .object({
      id: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
    })
    .optional(),
  sourceMode: z.enum(["postgresql", "mock"]).optional(),
  counts: z.record(z.string(), z.number()).optional(),
  tables: BackupTablesSchema,
});

export type AwashBackupPayload = z.infer<typeof AwashBackupSchema>;
