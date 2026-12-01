"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PushNotificationSetup from "./PushNotificationSetup";

export default function PayoutSetupBanner() {
  const [state, setState] = useState<string | null>(null);
  const [bankCaptured, setBankCaptured] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/v1/me/beneficiary", { cache: "no-store" }).then(r => r.json()).then(j => { if (active) { setState(j.ok ? j.data?.status.bankReadinessStatus ?? "MISSING_INFO" : "UNAVAILABLE"); setBankCaptured(j.ok && j.data?.bank.hasAccountNumber === true); } }).catch(() => { if (active) setState("UNAVAILABLE"); });
    return () => { active = false; };
  }, []);
  const missingBank = state === "MISSING_INFO" && !bankCaptured;
  return <aside style={{ padding: 16, margin: "16px auto", maxWidth: 720, border: "1px solid #d3b36c", borderRadius: 10, background: "#fff8e8", color: "#342c20" }}>
    <strong>{state === "BANK_READY" ? "Payout account ready" : missingBank ? "Complete your payout setup" : "Your payout account"}</strong>
    <p style={{ margin: "6px 0" }}>{missingBank ? "Add your bank details securely so Finance can prepare your commission payments. Your referrals remain attributed while setup is incomplete." : state === "MISSING_INFO" && bankCaptured ? "Your bank details are saved. Review any additional requirements in payout setup; Finance approval is still required." : state === "BANK_READY" ? "View your masked bank account and payment history." : `Status: ${state?.replaceAll("_", " ").toLowerCase() ?? "checking…"}. Review your details and next steps in payout setup.`}</p>
    <Link href="/my/beneficiary">{missingBank ? "Complete payout setup →" : "Manage payout account →"}</Link>{" · "}<Link href="/my/payments">Payment history →</Link>
    {missingBank && <PushNotificationSetup />}
  </aside>;
}
