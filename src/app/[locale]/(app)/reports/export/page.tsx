import { auth } from "@/server/auth";
import { isLocale, type Locale } from "@/lib/i18n";
import { listBranches } from "@/server/queries/branches";
import { listUsers } from "@/server/queries/users";
import { listFinalizedReportsForExport } from "@/server/queries/reports";
import { ReportsExportClient } from "@/components/ReportsExportClient";

export default async function ReportsExportPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const currentLocale: "en" | "am" =
    isLocale(locale) && locale === "am" ? "am" : "en";

  const session = await auth();
  const isSurveyor = session?.user?.role === "surveyor";

  const [branches, allUsers, initialData] = await Promise.all([
    listBranches(),
    !isSurveyor ? listUsers() : Promise.resolve([]),
    listFinalizedReportsForExport({
      surveyorId: isSurveyor ? session?.user?.id : undefined,
      includeItems: false,
      sortBy: "date_desc",
    }),
  ]);

  return (
    <ReportsExportClient
      locale={currentLocale}
      initialData={initialData}
      branches={branches}
      surveyors={allUsers.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
      }))}
      isSurveyor={isSurveyor}
    />
  );
}
