"use client";
import { useEffect, useState } from "react";
type Payment = { id: string; batchId: string; status: string; bankName: string; bankCountry: string | null; accountHolderName: string; destinationLast4: string; currency: string; amountCents: number; ledgerEntryIds: unknown; events: { id: string; actorId: string; action: string; bankReference: string | null; evidence: string | null; occurredAt: string }[] };
export default function PaymentsPanel() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [batches, setBatches] = useState<{ id: string; name: string; status: string }[]>([]);
  const [batchId, setBatchId] = useState("");
  const [allocations, setAllocations] = useState<{ id: string; earnerRefId: string; currency: string; amountCents: number; adjustments: { deltaCents: number }[] }[]>([]);
  const [allocationId, setAllocationId] = useState("");
  const [selected, setSelected] = useState("");
  const [reference, setReference] = useState("");
  const [evidence, setEvidence] = useState("");
  const [matchedAmount, setMatchedAmount] = useState("");
  const [valueDate, setValueDate] = useState("");
  const [coordinates, setCoordinates] = useState<{ accountNumber: string; accountType: string; swiftBic: string | null } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const [p, b] = await Promise.all([fetch("/api/v1/admin/payouts/payments", { cache: "no-store" }), fetch("/api/v1/admin/payouts/batches", { cache: "no-store" })]);
    if (!p.ok || !b.ok) throw new Error("Could not load payments. Refresh or contact Finance support.");
    const data = await p.json(); setPayments(data.payments); setAllocations(data.allocations); setBatches((await b.json()).batches);
  }
  useEffect(() => { refresh().catch(e => setMessage(e.message)); }, []);
  async function act(action: string) {
    setBusy(true); setMessage(""); setCoordinates(null);
    try {
      const r = await fetch("/api/v1/admin/payouts/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action === "prepare" ? { action, batchId } : action === "prepareAllocation" ? { action, allocationId } : { action, id: selected, bankReference: reference, evidence, ...(action === "settle" ? { matchedAmountCents: Math.round(Number(matchedAmount) * 100), valueDate } : {}) }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Action failed.");
      if (action === "reveal") setCoordinates(j.result);
      else { setMessage("Recorded. No bank transfer was initiated by OKÜ."); setReference(""); setEvidence(""); await refresh(); }
    } catch (e) { setMessage(e instanceof Error ? e.message : "Action failed."); }
    finally { setBusy(false); }
  }
  const p = payments.find(p => p.id === selected);
  return <section style={{ border: "1px solid #ddd", borderRadius: 12, padding: 20, margin: "24px 0", background: "#fff" }}>
    <h2>Individual payments & settlement ledger</h2>
    <p>Individual referrer payment: select an approved commission allocation with an explicit earning rule. No influencer profile is required. Another Finance reviewer must approve the resulting payment.</p>
    <label>Approved commission <select value={allocationId} onChange={e => setAllocationId(e.target.value)} style={{ maxWidth: "100%" }}><option value="">Select allocation</option>{allocations.map(a => <option key={a.id} value={a.id}>{a.id} · earner {a.earnerRefId} · {a.currency} {((a.amountCents + a.adjustments.reduce((s, x) => s + x.deltaCents, 0)) / 100).toFixed(2)}</option>)}</select></label>{" "}<button disabled={busy || !allocationId} onClick={() => act("prepareAllocation")}>Prepare individual payment</button>
    <p>Prepare one instruction per recipient from an approved batch. A batch may contain one person or many. Transfers are made in the bank portal; this screen records and reconciles them. Exporting a batch never marks it paid.</p>
    <label>Approved batch <select value={batchId} onChange={e => setBatchId(e.target.value)}><option value="">Select a batch</option>{batches.filter(b => b.status === "APPROVED").map(b => <option key={b.id} value={b.id}>{b.name || b.id}</option>)}</select></label>{" "}
    <button disabled={busy || !batchId} onClick={() => act("prepare")}>Prepare recipient payments</button>
    <p role="status">{message}</p>
    <label>Payment <select style={{ maxWidth: "100%" }} value={selected} onChange={e => { setSelected(e.target.value); setCoordinates(null); setReference(""); setEvidence(""); setMatchedAmount(""); setValueDate(""); }}><option value="">Select payment / view history</option>{payments.map(p => <option key={p.id} value={p.id}>{p.accountHolderName} · {p.currency} {(p.amountCents / 100).toFixed(2)} · {p.status} · {p.id}</option>)}</select></label>
    {!payments.length && <p>No payment instructions yet. Complete beneficiary setup and approve a batch first.</p>}
    {p && <div style={{ marginTop: 20, overflowWrap: "anywhere" }}>
      <h3>{p.accountHolderName} · {p.currency} {(p.amountCents / 100).toFixed(2)} · {p.status}</h3>
      {p.status === "AWAITING_APPROVAL" && <button disabled={busy} onClick={() => act("approve")}>Approve individual payment (different reviewer required)</button>}
      {["READY", "FAILED"].includes(p.status) && <div><label>Replacement/retry review reason<textarea value={evidence} onChange={e => setEvidence(e.target.value)} maxLength={2000} /></label><button disabled={busy || evidence.trim().length < 10} onClick={() => act("reprepare")}>Reprepare verified destination / retry (new approval required)</button><p>Only retry after the bank confirms failure and no attempt remains pending. Previous instructions and evidence remain in the audit trail.</p></div>}
      <p>{p.bankName} ({p.bankCountry ?? "country pending review"}) · •••• {p.destinationLast4}</p>
      <p>Payment {p.id} · Batch {p.batchId}</p><p>Commission ledger entries: {JSON.stringify(p.ledgerEntryIds)}</p>
      {p.status === "READY" && <><button disabled={busy} onClick={() => act("reveal")}>View transfer details (audited)</button>{coordinates && <div style={{ padding: 12, border: "1px solid #c99", marginTop: 8 }}><p>Account: {coordinates.accountNumber}</p><p>Type: {coordinates.accountType} · SWIFT: {coordinates.swiftBic ?? "not provided"}</p><button onClick={() => setCoordinates(null)}>Hide account</button></div>}</>}
      {["READY", "SUBMITTED"].includes(p.status) && <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
        <label>Bank transaction reference<input style={{ width: "100%" }} maxLength={200} value={reference} onChange={e => setReference(e.target.value)} /></label>
        <label>Evidence / private receipt or bank statement reference<textarea style={{ width: "100%" }} maxLength={2000} value={evidence} onChange={e => setEvidence(e.target.value)} /></label>
        <p>Record the bank’s actual result. Include the statement/receipt identifier and bank value date. Do not paste full account numbers or sensitive documents here.</p>
        {p.status === "SUBMITTED" && <><label>Settled amount in {p.currency}<input inputMode="decimal" value={matchedAmount} onChange={e => setMatchedAmount(e.target.value)} /></label><label>Bank value date<input type="date" value={valueDate} onChange={e => setValueDate(e.target.value)} /></label></>}
        {p.status === "READY" ? <button disabled={busy || reference.trim().length < 3 || evidence.trim().length < 10} onClick={() => act("submit")}>Record transfer submitted in bank</button> : <><button disabled={busy || reference.trim().length < 3 || evidence.trim().length < 10} onClick={() => act("settle")}>Confirm bank settlement (different reviewer required)</button><button disabled={busy || reference.trim().length < 3 || evidence.trim().length < 10} onClick={() => act("fail")}>Record confirmed bank failure</button></>}
      </div>}
      {p.events.map(e => <article key={e.id} style={{ padding: "12px 0", borderBottom: "1px solid #eee" }}><strong>{e.action}</strong> · {new Date(e.occurredAt).toLocaleString()} · actor {e.actorId}{e.bankReference && <p>Bank reference: {e.bankReference}</p>}{e.evidence && <p>Evidence: {e.evidence}</p>}</article>)}
    </div>}
  </section>;
}
