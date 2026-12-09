import { renderToBuffer } from "@react-pdf/renderer";
import { NextRequest } from "next/server";
import { getReport } from "@/server/queries/reports";
import { SurveyReportPdf } from "@/pdf/SurveyReportPdf";
import {
  getSupervisorBranchRestriction,
  requireApiSession,
} from "@/server/permissions";
import { getMessages } from "@/lib/i18n";
import { env } from "@/lib/env";
import {
  buildReportVerifyUrl,
  generateQrDataUrl,
  signReportVerificationPayload,
} from "@/lib/security/reportVerification";
import type { Locale } from "@/lib/zod";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireApiSession();
  if (guard.response) return guard.response;
  const user = guard.user;

  const { id } = await params;
  const data = await getReport(id);
  if (!data) {
    return new Response("Not found", { status: 404 });
  }
  const restrictedBranchId = getSupervisorBranchRestriction(user);
  if (
    (user.role === "surveyor" && data.report.surveyorId !== user.id) ||
    (restrictedBranchId != null && data.report.branchId !== restrictedBranchId)
  ) {
    return new Response("Forbidden", { status: 403 });
  }

  const lang = (data.report.printLang ?? "am") as Locale;
  const messages = getMessages(lang);

  let verification: { qrDataUrl: string; sig: string } | null = null;
  if (data.report.status === "finalized" && data.report.reportNo) {
    const sig = signReportVerificationPayload({
      id: data.report.id,
      reportNo: data.report.reportNo,
      revisionNo: data.report.revisionNo,
      finalizedAt: data.report.finalizedAt,
    });
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    const proto = req.headers.get("x-forwarded-proto") || "https";
    const origin = env.APP_URL || (host ? `${proto}://${host}` : "");
    const verifyUrl = buildReportVerifyUrl({
      origin,
      locale: lang,
      id: data.report.id,
      sig,
    });
    const qrDataUrl = await generateQrDataUrl(verifyUrl);
    verification = { qrDataUrl, sig };
  }

  const buffer = await renderToBuffer(
    SurveyReportPdf({
      locale: lang,
      messages,
      report: data.report,
      branchName: data.branchName,
      items: data.items,
      verification,
    }),
  );

  // Buffer is a Uint8Array subclass at runtime, but TypeScript's
  // lib.dom.d.ts doesn't accept it directly as BodyInit. Wrapping it
  // as Uint8Array satisfies the type without copying bytes.
  const body = new Uint8Array(buffer);

  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${data.report.reportNo ?? "draft"}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}