import { getOptionalSession } from "@/server/auth/session";
import { redirect } from "next/navigation";
import { listPayments } from "@/server/payouts/paymentInstructions";
import Link from "next/link";
export const dynamic = "force-dynamic";
export default async function PaymentsPage() {
  const auth = await getOptionalSession();
  if (!auth) redirect("/login?callbackUrl=/my/payments");
  const payments = await listPayments(auth.userId);
  return <main style={{ maxWidth: 800, margin: "40px auto", padding: 20 }}>
    <h1>Your commission payments</h1><Link href="/my/beneficiary">Manage payout account</Link>{" · "}<Link href="/referrer/dashboard">Referrer dashboard</Link>
    <p>Prepared and submitted payments are not yet settled. Only bank-confirmed payments reviewed by Finance appear as settled.</p>
    {!payments.length && <p>No payment instructions yet. Your accrued commissions remain visible in your earnings dashboard.</p>}
    {payments.map(p => <article key={p.id} style={{ border: "1px solid #ddd", padding: 16, marginTop: 16, borderRadius: 10 }}>
      <h2>{p.currency} {(p.amountCents / 100).toFixed(2)} — {p.status}</h2>
      <p>{p.bankName} · account •••• {p.destinationLast4} · {p.accountHolderName}</p>
      <p>Payment {p.id} · Batch {p.batchId}</p>
      {p.events.filter(e => e.action !== "COORDINATES_VIEWED").map(e => <p key={e.id}>{e.action} · {e.occurredAt.toISOString().slice(0, 10)}{e.bankReference ? ` · Reference ${e.bankReference}` : ""}</p>)}
    </article>)}
  </main>;
}
