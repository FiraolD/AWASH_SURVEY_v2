import { NextRequest, NextResponse } from "next/server";
import { listTopParts, searchParts } from "@/server/queries/parts";
import { getAuthorizedSession } from "@/server/permissions";
import { checkRateLimit } from "@/server/rate-limit";

export async function GET(req: NextRequest) {
  const user = await getAuthorizedSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit({
    key: `parts-search:${user.id}`,
    max: 120,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      },
    );
  }

  const q = req.nextUrl.searchParams.get("q") ?? "";
  const limit = Math.min(100, Number(req.nextUrl.searchParams.get("limit") ?? 40));

  if (req.nextUrl.searchParams.get("top") === "1") {
    const items = await listTopParts(Math.min(limit, 24));
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  }

  if (!q.trim()) {
    return NextResponse.json({ items: [] });
  }

  try {
    const items = await searchParts(q, limit);
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  } catch (error) {
    console.error("Search failed:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}