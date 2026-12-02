import { getOptionalSession } from "@/server/auth/session";
import { redirect } from "next/navigation";
import { getOwnProfile } from "@/server/beneficiaries/beneficiaryService";
import { listOwnDocuments } from "@/server/beneficiaries/beneficiaryDocumentService";
import BeneficiaryAccountContent from "@/components/account/BeneficiaryAccountContent";

export const dynamic = "force-dynamic";
export const metadata = { manifest: "/payout.webmanifest" };

export default async function MyBeneficiaryPage() {
  const auth = await getOptionalSession();
  if (!auth) redirect("/login?callbackUrl=/my/beneficiary");
  const userId = auth.userId;
  const [profile, documents] = await Promise.all([
    getOwnProfile(userId),
    listOwnDocuments(userId),
  ]);

  return <BeneficiaryAccountContent profile={profile} documents={documents} />;
}
