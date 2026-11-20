import { NextRequest, NextResponse } from "next/server";
import { listTopParts, searchParts } from "@/server/queries/parts";
import { getActiveSession } from "@/server/permissions";

export async function GET(req: NextRequest) {
  const user = await getActiveSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q") ?? "";
  const requestedLimit = Number(req.nextUrl.searchParams.get("limit") ?? 40);
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1) {
    return NextResponse.json({ error: "Invalid result limit" }, { status: 400 });
  }
  if (q.length > 200) {
    return NextResponse.json({ error: "Search query is too long" }, { status: 400 });
  }
  const limit = Math.min(100, requestedLimit);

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