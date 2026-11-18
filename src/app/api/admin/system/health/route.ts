import { NextResponse } from "next/server";
import { requireRole } from "@/server/permissions";
import { getSystemHealth } from "@/server/system/healthAndBackup";
import {
  formatErrorDetails,
  getErrorLogs,
  getErrorLogSummary,
  recordErrorLog,
} from "@/lib/system/errorLog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    await requireRole("admin");
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return NextResponse.json(
      { error: msg === "FORBIDDEN" ? "Forbidden" : "Unauthorized" },
      { status: msg === "FORBIDDEN" ? 403 : 401 },
    );
  }

  try {
    const health = await getSystemHealth();
    const errorSummary = getErrorLogSummary();
    const errors = getErrorLogs({ limit: 150 });
    return NextResponse.json(
      { health, errorSummary, errors },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    const details = formatErrorDetails(err);
    recordErrorLog({
      level: "error",
      source: "api:system:health",
      message: details.message,
      stack: details.stack,
      route: "GET /api/admin/system/health",
    });
    return NextResponse.json(
      { error: details.message },
      { status: 500 },
    );
  }
}
