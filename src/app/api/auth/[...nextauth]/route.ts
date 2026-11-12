import { NextRequest } from "next/server";
import { handlers } from "@/server/auth";

function normalizeProxyRequest(req: NextRequest): NextRequest {
  const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (!fwdHost) return req;

  const fwdProto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    req.nextUrl.protocol.replace(":", "") ||
    "https";

  const targetOrigin = `${fwdProto}://${fwdHost}`;
  if (req.nextUrl.origin === targetOrigin) return req;

  const targetUrl = new URL(
    `${req.nextUrl.pathname}${req.nextUrl.search}`,
    targetOrigin,
  );

  const headers = new Headers(req.headers);
  headers.set("host", fwdHost);

  if (req.method === "GET" || req.method === "HEAD") {
    return new NextRequest(targetUrl, {
      method: req.method,
      headers,
    });
  }

  const init: ConstructorParameters<typeof NextRequest>[1] & { duplex?: "half" } = {
    method: req.method,
    headers,
    body: req.body,
    duplex: "half",
  };

  return new NextRequest(targetUrl, init);
}

export async function GET(req: NextRequest) {
  return handlers.GET(normalizeProxyRequest(req));
}

export async function POST(req: NextRequest) {
  return handlers.POST(normalizeProxyRequest(req));
}