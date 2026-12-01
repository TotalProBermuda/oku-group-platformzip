"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
type Row = { userId: string; name: string | null; email: string; status: string; accountLast4: string | null };
export default function PayoutSetupRoster() {
  const [rows, setRows] = useState<Row[]>([]); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/v1/admin/payouts/setup-requests", { cache: "no-store" }).then(r => r.json()).then(j => { if (j.roster) setRows(j.roster); else setMessage(j.error); }).catch(() => setMessage("Could not load payout setup coverage.")); }, []);
  async function request(row: Row) {
    if (!window.confirm(`Send a secure payout-setup request to ${row.name ?? row.email} (${row.email})? The message links to the portal and never includes bank details.`)) return;
    setBusy(true); try {
      const r = await fetch("/api/v1/admin/payouts/setup-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: row.userId }) });
      const j = await r.json(); setMessage(j.message ?? j.error);
    } catch { setMessage("Request failed; try again."); } finally { setBusy(false); }
  }
  return <section style={{ padding: 20, border: "1px solid #ddd", borderRadius: 12, marginBottom: 24 }}>
    <h2>Existing earners — payout setup coverage</h2>
    <p>Active linked portal accounts and earning roles. This list is not proof of a compensation agreement or payable earnings. Demo-domain accounts are excluded. Profiles without portal access must be repaired in Users before requesting setup.</p>
    <p role="status">{message}</p><div style={{ overflowX: "auto" }}><table style={{ width: "100%", textAlign: "left" }}><thead><tr><th>Earner</th><th>Setup status</th><th>Account</th><th>Action</th></tr></thead><tbody>{rows.map(r => <tr key={r.userId}><td>{r.name}<br />{r.email}</td><td>{r.status.replaceAll("_", " ")}</td><td>{r.accountLast4 ? `•••• ${r.accountLast4}` : "Not captured"}</td><td>{r.status !== "BANK_READY" && <button disabled={busy} onClick={() => request(r)}>Send setup request</button>}</td></tr>)}</tbody></table></div>
    <p><Link href="/admin/users">Manage portal access</Link>{" · "}<Link href="/admin/compensation">Review earning agreements</Link>{" · "}<Link href="/admin/payouts">Payments and ledger</Link></p>
  </section>;
}
