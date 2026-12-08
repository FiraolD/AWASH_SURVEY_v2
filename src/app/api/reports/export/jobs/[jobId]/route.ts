import { NextRequest, NextResponse } from "next/server";
import { getAuthorizedSession } from "@/server/permissions";
import { getExportJobForUser } from "@/server/export/jobQueue";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const user = await getAuthorizedSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { jobId } = await params;
  const download = req.nextUrl.searchParams.get("download") === "1";
  const job = await getExportJobForUser(jobId, user.id, download);
  if (!job) {
    return NextResponse.json(
      { error: "Export job not found or expired." },
      { status: 404 },
    );
  }

  if (download) {
    if (job.status !== "ready" || !job.bytes) {
      return NextResponse.json(
        { error: "Export job is not ready yet.", status: job.status },
        { status: 409 },
      );
    }

    const body = new Uint8Array(job.bytes);
    return new Response(body, {
      headers: {
        "Content-Type": job.mimeType,
        "Content-Disposition": `attachment; filename="${job.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(
    {
      jobId: job.id,
      status: job.status,
      format: job.format,
      totalReports: job.totalReports,
      filename: job.filename,
      error: job.error,
      createdAt: new Date(job.createdAt).toISOString(),
      completedAt: job.completedAt
        ? new Date(job.completedAt).toISOString()
        : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
