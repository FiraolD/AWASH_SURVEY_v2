import { redirect } from "next/navigation";
import { getActiveSession } from "@/server/permissions";

export default async function LocaleIndex({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const session = await getActiveSession();
  redirect(session ? `/${locale}/reports` : `/${locale}/login`);
}