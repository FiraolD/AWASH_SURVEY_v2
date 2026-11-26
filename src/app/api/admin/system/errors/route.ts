import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "~db/index";
import { getActiveSession, requireRole } from "@/server/permissions";
import { checkRateLimit } from "@/server/rate-limit";
import {
  recordErrorLog,
  type ErrorLogLevel,
} from "@/lib/system/errorLog";
import {
  clearAllErrorLogs,
  queryErrorLogs,
  queryErrorLogSummary,
} from "@/server/system/errorPersistence";
import { env } from "@/lib/env";
import { extractClientIp } from "@/lib/http/client-ip";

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

  const [summary, errors] = await Promise.all([
    queryErrorLogSummary(),
    queryErrorLogs({ level, q, limit }),
  ]);

  return NextResponse.json(
    { summary, errors },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getActiveSession().catch(() => null);
    const clientIp =
      extractClientIp(req.headers, env.TRUST_PROXY_HEADERS) || "anon";
    const rl = await checkRateLimit({
      key: `client-error:${sessionUser?.id ?? clientIp}`,
      max: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const body = await req.json();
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
  } catch {
    return NextResponse.json({ error: "Failed to record error" }, { status: 400 });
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

  const cleared = await clearAllErrorLogs();
  try {
    await db.insert(schema.auditLog).values({
      actorId: admin.id,
      actorEmail: admin.email ?? "admin",
      entity: "system_errors",
      entityId: "error-logs",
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
    summary: await queryErrorLogSummary(),
  });
}
