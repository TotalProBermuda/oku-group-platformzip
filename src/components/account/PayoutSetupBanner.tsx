"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PushNotificationSetup from "./PushNotificationSetup";

export default function PayoutSetupBanner() {
  const [state, setState] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/v1/me/beneficiary", { cache: "no-store" }).then(r => r.json()).then(j => { if (active) setState(j.ok ? j.data?.status.bankReadinessStatus ?? "MISSING_INFO" : "UNAVAILABLE"); }).catch(() => { if (active) setState("UNAVAILABLE"); });
    return () => { active = false; };
  }, []);
  return <aside style={{ padding: 16, margin: "16px auto", maxWidth: 720, border: "1px solid #d3b36c", borderRadius: 10, background: "#fff8e8", color: "#342c20" }}>
    <strong>{state === "BANK_READY" ? "Payout account ready" : state === "MISSING_INFO" ? "Complete your payout setup" : "Your payout account"}</strong>
    <p style={{ margin: "6px 0" }}>{state === "MISSING_INFO" ? "Add your bank details securely so Finance can prepare your commission payments. Your referrals remain attributed while setup is incomplete." : state === "BANK_READY" ? "View your masked bank account and payment history." : `Status: ${state?.replaceAll("_", " ").toLowerCase() ?? "checking…"}. Review your details and next steps in payout setup.`}</p>
    <Link href="/my/beneficiary">{state === "MISSING_INFO" ? "Complete payout setup →" : "Manage payout account →"}</Link>{" · "}<Link href="/my/payments">Payment history →</Link>
    {state === "MISSING_INFO" && <PushNotificationSetup />}
  </aside>;
}
