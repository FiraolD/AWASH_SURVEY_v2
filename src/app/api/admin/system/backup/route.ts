import { NextResponse } from "next/server";
import { requireRole } from "@/server/permissions";
import { createDatabaseBackup } from "@/server/system/healthAndBackup";
import { formatErrorDetails, recordErrorLog } from "@/lib/system/errorLog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  let admin;
  try {
    admin = await requireRole("admin");
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return NextResponse.json(
      { error: msg === "FORBIDDEN" ? "Forbidden" : "Unauthorized" },
      { status: msg === "FORBIDDEN" ? 403 : 401 },
    );
  }

  try {
    const { filename, payload } = await createDatabaseBackup({
      id: admin.id,
      email: admin.email ?? "admin",
    });

    // streamed: serverless hosts cap buffered responses at a few MB
    return new NextResponse(new Blob([JSON.stringify(payload)]).stream(), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    const details = formatErrorDetails(err);
    recordErrorLog({
      level: "error",
      source: "api:system:backup",
      message: `Backup export failed: ${details.message}`,
      stack: details.stack,
      route: "GET /api/admin/system/backup",
      userId: admin.id,
      userEmail: admin.email ?? null,
    });
    return NextResponse.json(
      { error: details.message },
      { status: 500 },
    );
  }
}
