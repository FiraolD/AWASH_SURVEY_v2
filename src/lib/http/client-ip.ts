type HeaderReader = Pick<Headers, "get"> | null | undefined;

const IPV4_OR_IPV6_LIKE = /^[a-fA-F0-9:.%_-]{3,64}$/;

/**
 * Extracts the client IP from proxy headers ONLY when `trustProxyHeaders` is explicitly enabled.
 * Without a trusted reverse proxy stripping/overwriting `X-Forwarded-For`, trusting forwarded
 * headers lets attackers spoof arbitrary IPs to bypass login throttling and rate limits.
 */
export function extractClientIp(
  headers: HeaderReader,
  trustProxyHeaders: boolean,
): string {
  if (!trustProxyHeaders || !headers) return "";
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const candidate = xff.split(",")[0]?.trim() ?? "";
    if (candidate && IPV4_OR_IPV6_LIKE.test(candidate)) {
      return candidate;
    }
  }
  const realIp = headers.get("x-real-ip")?.trim() ?? "";
  if (realIp && IPV4_OR_IPV6_LIKE.test(realIp)) {
    return realIp;
  }
  return "";
}
