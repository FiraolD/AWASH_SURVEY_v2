import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/server/permissions";
import { restoreDatabaseBackup } from "@/server/system/healthAndBackup";
import { formatErrorDetails, recordErrorLog } from "@/lib/system/errorLog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: NextRequest) {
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
    const contentType = req.headers.get("content-type") ?? "";
    let rawJson: unknown;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing backup file in upload form." },
          { status: 400 },
        );
      }
      const text = await file.text();
      rawJson = JSON.parse(text);
    } else {
      rawJson = await req.json();
    }

    const result = await restoreDatabaseBackup(rawJson, {
      id: admin.id,
      email: admin.email ?? "admin",
    });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    const details = formatErrorDetails(err);
    recordErrorLog({
      level: "error",
      source: "api:system:restore",
      message: `Backup restore failed: ${details.message}`,
      stack: details.stack,
      route: "POST /api/admin/system/restore",
      userId: admin.id,
      userEmail: admin.email ?? null,
    });
    const isClientValidation =
      err instanceof SyntaxError ||
      /Invalid backup file|Backup rejected|Missing backup file/i.test(
        details.message,
      );
    return NextResponse.json(
      { error: details.message },
      { status: isClientValidation ? 400 : 500 },
    );
  }
}
