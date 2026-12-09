import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "~db/index";
import { reportPhotos, surveyReports } from "~db/schema";
import { withActor } from "@/server/audit";
import {
  getSupervisorBranchRestriction,
  requireApiSession,
} from "@/server/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  const guard = await requireApiSession();
  if (guard.response) return guard.response;
  const user = guard.user;

  const { id, photoId } = await params;
  const [report] = await db
    .select({
      id: surveyReports.id,
      surveyorId: surveyReports.surveyorId,
      branchId: surveyReports.branchId,
    })
    .from(surveyReports)
    .where(eq(surveyReports.id, id))
    .limit(1);

  if (!report) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const restrictedBranchId = getSupervisorBranchRestriction(user);
  if (
    (user.role === "surveyor" && report.surveyorId !== user.id) ||
    (restrictedBranchId != null && report.branchId !== restrictedBranchId)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [photo] = await db
    .select({
      mimeType: reportPhotos.mimeType,
      fileName: reportPhotos.fileName,
      dataBytes: reportPhotos.dataBytes,
    })
    .from(reportPhotos)
    .where(and(eq(reportPhotos.id, photoId), eq(reportPhotos.reportId, id)))
    .limit(1);

  if (!photo || !photo.dataBytes) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const bytes = new Uint8Array(
    Buffer.isBuffer(photo.dataBytes)
      ? photo.dataBytes
      : Buffer.from(photo.dataBytes as ArrayBuffer),
  );

  return new Response(bytes, {
    headers: {
      "Content-Type": photo.mimeType,
      "Content-Disposition": `inline; filename="${photo.fileName.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  const guard = await requireApiSession();
  if (guard.response) return guard.response;
  const user = guard.user;

  const { id, photoId } = await params;
  const [report] = await db
    .select({
      id: surveyReports.id,
      status: surveyReports.status,
      surveyorId: surveyReports.surveyorId,
      branchId: surveyReports.branchId,
    })
    .from(surveyReports)
    .where(eq(surveyReports.id, id))
    .limit(1);

  if (!report) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (report.status !== "draft") {
    return NextResponse.json(
      { error: "Photos can only be removed from draft reports." },
      { status: 400 },
    );
  }

  const restrictedBranchId = getSupervisorBranchRestriction(user);
  if (
    (user.role === "surveyor" && report.surveyorId !== user.id) ||
    (restrictedBranchId != null && report.branchId !== restrictedBranchId)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await withActor(
    { id: user.id, email: user.email ?? "" },
    async (tx) => {
      await tx
        .delete(reportPhotos)
        .where(and(eq(reportPhotos.id, photoId), eq(reportPhotos.reportId, id)));
    },
  );

  return NextResponse.json({ ok: true });
}
