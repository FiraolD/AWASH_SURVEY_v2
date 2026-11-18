import { redirect } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";
import { getActiveSession } from "@/server/permissions";
import { getSystemHealth } from "@/server/system/healthAndBackup";
import { getErrorLogs, getErrorLogSummary } from "@/lib/system/errorLog";
import { SystemConsoleClient } from "@/components/SystemConsoleClient";

export const dynamic = "force-dynamic";

export default async function AdminSystemPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const currentLocale: Locale = isLocale(locale) ? locale : "am";

  const user = await getActiveSession();
  if (!user) redirect(`/${currentLocale}/login`);
  if (user.role !== "admin") redirect(`/${currentLocale}/reports`);

  const [health, summary, errors] = await Promise.all([
    getSystemHealth(),
    Promise.resolve(getErrorLogSummary()),
    Promise.resolve(getErrorLogs({ limit: 150 })),
  ]);

  return (
    <SystemConsoleClient
      locale={currentLocale}
      initialHealth={health}
      initialErrors={errors}
      initialSummary={summary}
    />
  );
}
