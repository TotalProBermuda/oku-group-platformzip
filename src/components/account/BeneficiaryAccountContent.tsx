"use client";
import Link from "next/link";
import { usePayoutCopy } from "@/i18n/usePayoutCopy";
import type { BeneficiaryProfileView } from "@/server/beneficiaries/beneficiaryService";
import type { DocumentView } from "./BeneficiaryDocumentsUploader";
import BeneficiarySelfServiceForm from "./BeneficiarySelfServiceForm";
import PushNotificationSetup from "./PushNotificationSetup";
import { PrivacyNoticePanel } from "@/components/trust";

export default function BeneficiaryAccountContent({ profile, documents }: { profile: BeneficiaryProfileView | null; documents: DocumentView[] }) {
  const { p } = usePayoutCopy();
  return <div style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px" }}>
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 11, color: "#7d7269", textTransform: "uppercase", letterSpacing: "0.07em" }}>{p("myAccount")}</div>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginTop: 4 }}>{p("title")}</h1>
      <Link href="/my/payments">{p("history")}</Link>{" · "}<Link href="/referrer/dashboard">{p("dashboard")}</Link>
      <p style={{ color: "#5a4f47", marginTop: 8, lineHeight: 1.55 }}>{p("intro")}</p>
      <p><strong>{p("onboarding")}</strong>{" "}{p("steps")}</p>
    </div>
    <BeneficiarySelfServiceForm initial={profile} initialDocuments={documents} />
    <PushNotificationSetup />
    <div style={{ marginTop: 20 }}><PrivacyNoticePanel surface="beneficiary" /></div>
  </div>;
}
