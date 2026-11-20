import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "~db/index";
import { getActiveSession, requireRole } from "@/server/permissions";
import {
  readLimitedBody,
  RequestBodyTooLargeError,
} from "@/lib/http/read-limited-body";
import {
  clearErrorLogs,
  getErrorLogs,
  getErrorLogSummary,
  recordErrorLog,
  type ErrorLogLevel,
} from "@/lib/system/errorLog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PostErrorSchema = z.object({
  level: z.enum(["error", "warn"]).optional().default("error"),
  source: z.string().min(1).max(80).optional().default("client"),
  message: z.string().min(1).max(1000),
  stack: z.string().max(4000).nullable().optional(),
  route: z.string().max(240).nullable().optional(),
  meta: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireRole("admin");
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return NextResponse.json(
      { error: msg === "FORBIDDEN" ? "Forbidden" : "Unauthorized" },
      { status: msg === "FORBIDDEN" ? 403 : 401 },
    );
  }

  const sp = req.nextUrl.searchParams;
  const levelParam = sp.get("level");
  const level: ErrorLogLevel | "all" =
    levelParam === "error" || levelParam === "warn" ? levelParam : "all";
  const q = sp.get("q") ?? undefined;
  const limitRaw = Number(sp.get("limit") ?? 150);
  const limit = Number.isFinite(limitRaw) ? limitRaw : 150;

  return NextResponse.json(
    {
      summary: getErrorLogSummary(),
      errors: getErrorLogs({ level, q, limit }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getActiveSession();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return NextResponse.json(
        { error: "Content-Type must be application/json." },
        { status: 415 },
      );
    }

    const maxBytes = 16 * 1024;
    const contentLength = Number(req.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return NextResponse.json({ error: "Error payload is too large." }, { status: 413 });
    }
    const bytes = await readLimitedBody(req.body, maxBytes);
    const body = JSON.parse(new TextDecoder().decode(bytes));
    const parsed = PostErrorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid error payload" }, { status: 400 });
    }
    const entry = recordErrorLog({
      level: parsed.data.level,
      source: parsed.data.source,
      message: parsed.data.message,
      stack: parsed.data.stack ?? null,
      route: parsed.data.route ?? null,
      userId: sessionUser?.id ?? null,
      userEmail: sessionUser?.email ?? null,
      meta: parsed.data.meta ?? null,
    });
    return NextResponse.json({ ok: true, id: entry.id }, { status: 201 });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json({ error: "Error payload is too large." }, { status: 413 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
    console.error("Failed to record client error:", error);
    return NextResponse.json({ error: "Failed to record error" }, { status: 500 });
  }
}

export async function DELETE() {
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

  const cleared = clearErrorLogs();
  try {
    await db.insert(schema.auditLog).values({
      actorId: admin.id,
      actorEmail: admin.email ?? "admin",
      entity: "system_errors",
      entityId: "ring-buffer",
      action: "CLEAR_ERROR_LOGS",
      changes: { cleared },
      diff: null,
      rowPk: null,
      requestId: null,
    });
  } catch {
    // Non-fatal
  }

  return NextResponse.json({
    ok: true,
    cleared,
    summary: getErrorLogSummary(),
  });
}
