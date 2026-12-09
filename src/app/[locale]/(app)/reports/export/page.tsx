import {
  getActiveSession,
  getSupervisorBranchRestriction,
} from "@/server/permissions";
import { isLocale } from "@/lib/i18n";
import { listBranches } from "@/server/queries/branches";
import { listUsers } from "@/server/queries/users";
import { listFinalizedReportsForExport } from "@/server/queries/reports";
import { ReportsExportClient } from "@/components/ReportsExportClient";
import { notFound } from "next/navigation";

export default async function ReportsExportPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const currentLocale: "en" | "am" =
    isLocale(locale) && locale === "am" ? "am" : "en";

  const user = await getActiveSession();
  if (!user) return notFound();
  const isSurveyor = user.role === "surveyor";
  const restrictedBranchId = getSupervisorBranchRestriction(user);

  const [branches, allUsers, initialData] = await Promise.all([
    listBranches(),
    !isSurveyor ? listUsers() : Promise.resolve([]),
    listFinalizedReportsForExport({
      surveyorId: isSurveyor ? user.id : undefined,
      branchId: restrictedBranchId,
      includeItems: false,
      sortBy: "date_desc",
    }),
  ]);

  const visibleBranches =
    restrictedBranchId != null
      ? branches.filter((b) => b.id === restrictedBranchId)
      : branches;
  const visibleUsers =
    restrictedBranchId != null
      ? allUsers.filter((u) => u.branchId === restrictedBranchId)
      : allUsers;

  return (
    <ReportsExportClient
      locale={currentLocale}
      initialData={initialData}
      branches={visibleBranches}
      surveyors={visibleUsers.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
      }))}
      isSurveyor={isSurveyor}
    />
  );
}
