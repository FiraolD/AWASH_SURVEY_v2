import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/server/permissions";
import { findDuplicateVehicleReports } from "@/server/queries/reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { response } = await requireApiSession();
  if (response) return response;

  const url = new URL(req.url);
  const reportId = url.searchParams.get("reportId") ?? "";
  const plateNo = url.searchParams.get("plateNo") ?? "";
  const chassisNo = url.searchParams.get("chassisNo") ?? "";
  const claimRef = url.searchParams.get("claimRef") ?? "";

  if (!plateNo.trim() && !chassisNo.trim() && !claimRef.trim()) {
    return NextResponse.json({ matches: [] });
  }

  const matches = await findDuplicateVehicleReports({
    excludeReportId: reportId,
    plateNo,
    chassisNo,
    claimRef,
  });

  return NextResponse.json({ matches });
}
