"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { needsPayoutSetup } from "@/lib/payoutSetupReminder";
type Row = { userId: string; name: string | null; email: string; status: string; accountLast4: string | null; pushDevices: number; lastReminder: { createdAt: string; deliveries: { channel: string; status: string }[] } | null };
export default function PayoutSetupRoster() {
  const [rows, setRows] = useState<Row[]>([]); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/v1/admin/payouts/setup-requests", { cache: "no-store" }).then(r => r.json()).then(j => { if (j.roster) setRows(j.roster); else setMessage(j.error); }).catch(() => setMessage("Could not load payout setup coverage.")); }, []);
  async function request(row: Row) {
    if (!window.confirm(`Send a secure payout-setup request to ${row.name ?? row.email} (${row.email})? Push will be attempted on opted-in devices, with email backup. One reminder per day. No bank details are included.`)) return;
    setBusy(true); try {
      const r = await fetch("/api/v1/admin/payouts/setup-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: row.userId }) });
      const j = await r.json(); setMessage(j.message ?? j.error);
      if (r.ok) { const fresh = await fetch("/api/v1/admin/payouts/setup-requests", { cache: "no-store" }).then(res => res.json()); if (fresh.roster) setRows(fresh.roster); }
    } catch { setMessage("Request failed; try again."); } finally { setBusy(false); }
  }
  return <section style={{ padding: 20, border: "1px solid #ddd", borderRadius: 12, marginBottom: 24 }}>
    <h2>Existing earners — payout setup coverage</h2>
    <p>Active linked portal accounts and earning roles. This list is not proof of a compensation agreement or payable earnings. Demo-domain accounts are excluded. Profiles without portal access must be repaired in Users before requesting setup. Requests attempt push on opted-in devices and send email backup, limited to one reminder per person per day. People who have submitted bank details are not asked to submit them again.</p>
    <p role="status">{message}</p><div style={{ overflowX: "auto" }}><table style={{ width: "100%", textAlign: "left" }}><thead><tr><th>Earner</th><th>Setup status</th><th>Account</th><th>Reminders</th><th>Action</th></tr></thead><tbody>{rows.map(r => <tr key={r.userId}><td>{r.name}<br />{r.email}</td><td>{r.status.replaceAll("_", " ")}</td><td>{r.accountLast4 ? `•••• ${r.accountLast4}` : "Not captured"}</td><td>{r.pushDevices} opted-in device(s)<br />{r.lastReminder ? <><time>{new Date(r.lastReminder.createdAt).toLocaleDateString()}</time><br />{r.lastReminder.deliveries.map(d => `${d.channel}: ${d.status}`).join(" · ")}</> : "No request yet"}</td><td>{needsPayoutSetup(r) && <button disabled={busy} onClick={() => request(r)}>Send setup request</button>}</td></tr>)}</tbody></table></div>
    <p><Link href="/admin/users">Manage portal access</Link>{" · "}<Link href="/admin/compensation">Review earning agreements</Link>{" · "}<Link href="/admin/payouts">Payments and ledger</Link></p>
  </section>;
}
