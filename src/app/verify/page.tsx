import { redirect } from "next/navigation";

export default async function VerifyRootRedirect({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; sig?: string }>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  if (sp.id) qs.set("id", sp.id);
  if (sp.sig) qs.set("sig", sp.sig);
  const query = qs.toString();
  redirect(`/en/verify${query ? `?${query}` : ""}`);
}
