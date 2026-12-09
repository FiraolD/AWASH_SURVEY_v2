import { createHmac, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { env } from "@/lib/env";

export type ReportVerificationPayload = {
  id: string;
  reportNo: string | null | undefined;
  revisionNo: number | null | undefined;
  finalizedAt: Date | string | null | undefined;
};

export function buildCanonicalVerificationString(
  payload: ReportVerificationPayload,
): string {
  let finalizedIso = "";
  if (payload.finalizedAt) {
    const dt =
      payload.finalizedAt instanceof Date
        ? payload.finalizedAt
        : new Date(payload.finalizedAt);
    if (!Number.isNaN(dt.getTime())) {
      finalizedIso = dt.toISOString();
    }
  }
  const rev = Number(payload.revisionNo ?? 0);
  const reportNo = (payload.reportNo ?? "").trim();
  return `${payload.id}|${reportNo}|${rev}|${finalizedIso}`;
}

export function signReportVerificationPayload(
  payload: ReportVerificationPayload,
): string {
  const canonical = buildCanonicalVerificationString(payload);
  return createHmac("sha256", env.AUTH_SECRET)
    .update(canonical)
    .digest("hex")
    .slice(0, 24);
}

export function verifyReportSignature(
  payload: ReportVerificationPayload,
  signature: string | null | undefined,
): boolean {
  if (!signature || typeof signature !== "string") return false;
  const clean = signature.trim().toLowerCase();
  if (!/^[a-f0-9]{24}$/.test(clean)) return false;

  const expected = signReportVerificationPayload(payload);
  const a = Buffer.from(clean, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function buildReportVerifyUrl(opts: {
  origin?: string | null;
  locale: string;
  id: string;
  sig: string;
}): string {
  const base = (opts.origin ?? "").replace(/\/+$/, "");
  const path = `/${opts.locale}/verify?id=${encodeURIComponent(opts.id)}&sig=${encodeURIComponent(opts.sig)}`;
  return base ? `${base}${path}` : path;
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    margin: 1,
    width: 140,
    errorCorrectionLevel: "M",
    color: {
      dark: "#05379a",
      light: "#ffffff",
    },
  });
}
