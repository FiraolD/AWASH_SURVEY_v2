import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/server/permissions";
import { restoreDatabaseBackup } from "@/server/system/healthAndBackup";
import { formatErrorDetails, recordErrorLog } from "@/lib/system/errorLog";
import {
  readLimitedBody,
  RequestBodyTooLargeError,
} from "@/lib/http/read-limited-body";
import { MAX_BACKUP_UPLOAD_MB } from "@/lib/system/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const MAX_BACKUP_BYTES = MAX_BACKUP_UPLOAD_MB * 1024 * 1024;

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
    if (
      !contentType.toLowerCase().startsWith("multipart/form-data") &&
      !contentType.toLowerCase().startsWith("application/json")
    ) {
      return NextResponse.json(
        { error: "Content-Type must be application/json or multipart/form-data." },
        { status: 415 },
      );
    }
    const contentLength = Number(req.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_BACKUP_BYTES) {
      throw new RequestBodyTooLargeError(MAX_BACKUP_BYTES);
    }
    const body = await readLimitedBody(req.body, MAX_BACKUP_BYTES);
    let rawJson: unknown;

    if (contentType.toLowerCase().startsWith("multipart/form-data")) {
      const formData = await new Response(new Uint8Array(body), {
        headers: { "content-type": contentType },
      }).formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing backup file in upload form." },
          { status: 400 },
        );
      }
      if (file.size > MAX_BACKUP_BYTES) {
        throw new RequestBodyTooLargeError(MAX_BACKUP_BYTES);
      }
      const text = await file.text();
      rawJson = JSON.parse(text);
    } else {
      rawJson = JSON.parse(new TextDecoder().decode(body));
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
      err instanceof RequestBodyTooLargeError ||
      err instanceof SyntaxError ||
      /Invalid backup file|Backup rejected|Missing backup file/i.test(
        details.message,
      );
    return NextResponse.json(
      { error: details.message },
      {
        status: err instanceof RequestBodyTooLargeError
          ? 413
          : isClientValidation
            ? 400
            : 500,
      },
    );
  }
}
