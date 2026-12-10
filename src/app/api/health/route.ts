import { NextResponse } from "next/server";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { db, isUsingMockDb } from "~db/index";
import { env, isProductionRuntime } from "@/lib/env";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const HAS_ETHIOPIC_FONT = existsSync(
  join(process.cwd(), "public", "fonts", "NotoSansEthiopic-Regular.ttf"),
);
const HAS_LOGO_ASSET = existsSync(join(process.cwd(), "public", "logo.jpg"));

export async function GET() {
  const start = Date.now();
  const checks: Record<string, string> = {};
  let ok = true;

  if (isUsingMockDb()) {
    checks.db = "mock";
    checks.migrations = "mock";
    checks.extensions = "mock";
    if (isProductionRuntime() && !env.ALLOW_MOCK_DB_IN_PROD) {
      ok = false;
    }
  } else {
    let dbConnected = false;
    try {
      await db.execute(sql`SELECT 1`);
      dbConnected = true;
    } catch {
      dbConnected = false;
    }

    if (dbConnected && isUsingMockDb()) {
      checks.db = "mock";
      checks.migrations = "mock";
      checks.extensions = "mock";
      if (isProductionRuntime() && !env.ALLOW_MOCK_DB_IN_PROD) {
        ok = false;
      }
    } else {
      checks.db = dbConnected ? "up" : "down";
      if (!dbConnected) {
        ok = false;
        checks.migrations = "unknown";
        checks.extensions = "unknown";
      } else {
        const [migRes, extRes] = await Promise.allSettled([
          db.execute<{ count: number }>(
            sql`SELECT count(*)::int AS count FROM _migrations`,
          ),
          db.execute<{ name: string }>(
            sql`SELECT name FROM pg_extension WHERE name IN ('pg_trgm','citext')`,
          ),
        ]);

        checks.migrations =
          migRes.status === "fulfilled" && migRes.value.rows[0]
            ? `${migRes.value.rows[0].count} applied`
            : "unknown";

        if (extRes.status === "fulfilled") {
          checks.extensions =
            extRes.value.rows.map((r) => r.name).sort().join(",") || "missing";
          if (
            !checks.extensions.includes("pg_trgm") ||
            !checks.extensions.includes("citext")
          ) {
            ok = false;
          }
        } else {
          checks.extensions = "unknown";
        }
      }
    }
  }

  if (
    isProductionRuntime() &&
    !env.ALLOW_MOCK_DB_IN_PROD &&
    !env.AUTH_SECRET_IS_CUSTOM
  ) {
    checks.auth_secret = "weak_fallback";
    ok = false;
  } else {
    checks.auth_secret = env.AUTH_SECRET_IS_CUSTOM ? "configured" : "fallback";
  }

  checks.fonts = HAS_ETHIOPIC_FONT ? "present" : "missing";
  checks.logo = HAS_LOGO_ASSET ? "present" : "missing";

  const body = {
    status: ok ? "ok" : "degraded",
    uptime_s: Math.round(process.uptime()),
    latency_ms: Date.now() - start,
    checks,
  };

  return NextResponse.json(body, {
    status: ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}