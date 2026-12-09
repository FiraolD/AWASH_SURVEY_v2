import { asc, count, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "~db/index";
import { reportPhotos, surveyReports } from "~db/schema";
import { withActor } from "@/server/audit";
import {
  getSupervisorBranchRestriction,
  requireApiSession,
} from "@/server/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_PHOTOS_PER_REPORT = 12;
const CATEGORY_SCHEMA = z.enum(["front", "rear", "vin", "damage", "salvage", "other"]);

function detectImageMime(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireApiSession();
  if (guard.response) return guard.response;
  const user = guard.user;

  const { id } = await params;
  const [report] = await db
    .select({
      id: surveyReports.id,
      surveyorId: surveyReports.surveyorId,
      branchId: surveyReports.branchId,
    })
    .from(surveyReports)
    .where(eq(surveyReports.id, id))
    .limit(1);

  if (!report) return NextResponse.json({ error: "Report not found" }, { status: 404 });

  const restrictedBranchId = getSupervisorBranchRestriction(user);
  if (
    (user.role === "surveyor" && report.surveyorId !== user.id) ||
    (restrictedBranchId != null && report.branchId !== restrictedBranchId)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const photos = await db
    .select({
      id: reportPhotos.id,
      category: reportPhotos.category,
      caption: reportPhotos.caption,
      mimeType: reportPhotos.mimeType,
      fileName: reportPhotos.fileName,
      sizeBytes: reportPhotos.sizeBytes,
      createdAt: reportPhotos.createdAt,
    })
    .from(reportPhotos)
    .where(eq(reportPhotos.reportId, id))
    .orderBy(asc(reportPhotos.createdAt));

  return NextResponse.json({
    photos: photos.map((p) => ({
      id: p.id,
      category: p.category,
      caption: p.caption ?? null,
      mimeType: p.mimeType,
      fileName: p.fileName,
      sizeBytes: Number(p.sizeBytes ?? 0),
      createdAt:
        p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt ?? ""),
    })),
  });
}

const jsonUploadSchema = z.object({
  category: CATEGORY_SCHEMA.default("damage"),
  caption: z.string().trim().max(240).optional().nullable(),
  fileName: z.string().trim().min(1).max(160),
  dataBase64: z.string().min(16),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireApiSession();
  if (guard.response) return guard.response;
  const user = guard.user;

  const { id } = await params;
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

  if (!report) return NextResponse.json({ error: "Report not found" }, { status: 404 });
  if (report.status !== "draft") {
    return NextResponse.json(
      { error: "Photos can only be uploaded to draft reports." },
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

  const [{ total }] = await db
    .select({ total: count() })
    .from(reportPhotos)
    .where(eq(reportPhotos.reportId, id));

  if (Number(total ?? 0) >= MAX_PHOTOS_PER_REPORT) {
    return NextResponse.json(
      { error: `Maximum ${MAX_PHOTOS_PER_REPORT} photos allowed per report.` },
      { status: 400 },
    );
  }

  let fileName = "photo.jpg";
  let category: z.infer<typeof CATEGORY_SCHEMA> = "damage";
  let caption: string | null = null;
  let bytes: Buffer;

  const ct = req.headers.get("content-type") ?? "";
  try {
    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Missing image file." }, { status: 400 });
      }
      fileName = file.name.slice(0, 160) || "photo.jpg";
      category = CATEGORY_SCHEMA.parse(form.get("category") ?? "damage");
      const rawCaption = form.get("caption");
      caption =
        typeof rawCaption === "string" && rawCaption.trim()
          ? rawCaption.trim().slice(0, 240)
          : null;
      bytes = Buffer.from(await file.arrayBuffer());
    } else {
      const parsed = jsonUploadSchema.parse(await req.json());
      fileName = parsed.fileName;
      category = parsed.category;
      caption = parsed.caption ? parsed.caption.slice(0, 240) : null;
      const b64 = parsed.dataBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
      bytes = Buffer.from(b64, "base64");
    }
  } catch {
    return NextResponse.json({ error: "Invalid photo upload payload." }, { status: 400 });
  }

  if (bytes.length === 0 || bytes.length > MAX_PHOTO_BYTES) {
    return NextResponse.json(
      { error: "Photo exceeds 2 MB limit or is empty." },
      { status: 400 },
    );
  }

  const verifiedMime = detectImageMime(bytes);
  if (!verifiedMime) {
    return NextResponse.json(
      { error: "Only JPEG, PNG, and WebP images are allowed." },
      { status: 400 },
    );
  }

  const inserted = await withActor(
    { id: user.id, email: user.email ?? "" },
    async (tx) => {
      const [row] = await tx
        .insert(reportPhotos)
        .values({
          reportId: id,
          category,
          caption,
          mimeType: verifiedMime,
          fileName: fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "photo.jpg",
          sizeBytes: bytes.length,
          dataBytes: bytes,
          uploadedBy: user.id,
        })
        .returning({
          id: reportPhotos.id,
          category: reportPhotos.category,
          caption: reportPhotos.caption,
          mimeType: reportPhotos.mimeType,
          fileName: reportPhotos.fileName,
          sizeBytes: reportPhotos.sizeBytes,
          createdAt: reportPhotos.createdAt,
        });
      return row;
    },
  );

  return NextResponse.json(
    {
      photo: {
        id: inserted.id,
        category: inserted.category,
        caption: inserted.caption ?? null,
        mimeType: inserted.mimeType,
        fileName: inserted.fileName,
        sizeBytes: Number(inserted.sizeBytes ?? bytes.length),
        createdAt:
          inserted.createdAt instanceof Date
            ? inserted.createdAt.toISOString()
            : String(inserted.createdAt ?? new Date().toISOString()),
      },
    },
    { status: 201 },
  );
}
