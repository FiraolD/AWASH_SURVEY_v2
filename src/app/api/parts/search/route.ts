import { NextRequest, NextResponse } from "next/server";
import { searchParts } from "@/server/queries/parts";
import { auth } from "@/server/auth";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q") ?? "";
  const limit = Math.min(100, Number(req.nextUrl.searchParams.get("limit") ?? 40));
<<<<<<< HEAD

  // Handle the "Top Parts" fetch when the search bar is empty
  if (req.nextUrl.searchParams.get("top") === "1") {
    const items = await listTopParts(Math.min(limit, 24));
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "private, max-age=60" } }
    );
  }

  if (!q.trim()) {
    return NextResponse.json({ items: [] });
  }

  try {
    const items = await searchParts(q, limit);
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "private, max-age=60" } }
    );
  } catch (error) {
    console.error("Search failed:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
=======
  if (!q.trim()) return NextResponse.json({ items: [] });
  const items = await searchParts(q, limit);
  return NextResponse.json({ items });
>>>>>>> fc59006e169cab5f3045cc0925af9670426a96d2
}