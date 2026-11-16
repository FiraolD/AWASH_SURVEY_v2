import { getActiveSession } from "@/server/permissions";

export const dynamic = "force-dynamic";

/** Lightweight "am I still signed in and active?" check used by the SessionGuard heartbeat. */
export async function GET() {
  const user = await getActiveSession();
  if (!user) return new Response("SESSION_EXPIRED", { status: 401, headers: { "Cache-Control": "no-store" } });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
