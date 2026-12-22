import { redirect } from "next/navigation";
import { SaliSuVetrina } from "@/components/marketing/SaliSuVetrina";

export const metadata = {
  title: "SaliSu — Il tragitto condiviso per Deloitte Bari",
  description:
    "Il carpooling quotidiano per i colleghi Deloitte Bari: condividi il tragitto casa-ufficio e dividete le spese reali.",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  if (code) {
    redirect(`/auth/callback?code=${encodeURIComponent(code)}&next=/home`);
  }

  return <SaliSuVetrina />;
}
