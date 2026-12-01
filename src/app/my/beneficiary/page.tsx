import { getOptionalSession } from "@/server/auth/session";
import { redirect } from "next/navigation";
import { getOwnProfile } from "@/server/beneficiaries/beneficiaryService";
import { listOwnDocuments } from "@/server/beneficiaries/beneficiaryDocumentService";
import BeneficiarySelfServiceForm from "@/components/account/BeneficiarySelfServiceForm";
import { PrivacyNoticePanel } from "@/components/trust";
import Link from "next/link";
import PushNotificationSetup from "@/components/account/PushNotificationSetup";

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

  return (
    <div style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px" }}>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: "#7d7269", textTransform: "uppercase", letterSpacing: "0.07em" }}>My account</div>
        <h1 style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>Your payout account</h1>
        <Link href="/my/payments">Payment history</Link>{" · "}<Link href="/referrer/dashboard">Referrer dashboard</Link>
        <p style={{ color: "#5a4f47", marginTop: 8, lineHeight: 1.55 }}>
          Complete this step to receive commission payments. OKÜ Finance reviews your receiving bank and confirms the available transfer route.
          Your account number is encrypted and only the last 4 digits are ever
          shown back to you.
        </p>
        <p><strong>Payout onboarding:</strong> 1. Add your receiving bank below. 2. Finance reviews it. 3. Track approved payments in your payment history. Device reminders are optional and do not affect eligibility.</p>
      </div>
      <BeneficiarySelfServiceForm initial={profile} initialDocuments={documents} />
      <PushNotificationSetup />
      <div style={{ marginTop: 20 }}>
        <PrivacyNoticePanel surface="beneficiary" />
      </div>
    </div>
  );
}
