"use client";

import { useState } from "react";
import Link from "next/link";
import { WDW_PROGRAMME } from "@/data/wdw2027";

export default function WdwReleasePage() {
  const [week, setWeek] = useState("W02");
  const [preview, setPreview] = useState<{ digest: string; publicPath?: string; kind: "programme" | "media" } | null>(null);
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: "preview" | "apply" | "preview-media" | "apply-media") {
    setBusy(true);
    try {
      const response = await fetch("/api/v1/admin/wdw-2027-release", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, week, ...(action.startsWith("apply") ? { digest: preview?.digest } : {}) }) });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || "Release unavailable.");
      setResult(JSON.stringify(body.data, null, 2));
      setPreview(action.startsWith("preview") ? { ...body.data, kind: action === "preview" ? "programme" : "media" } : null);
    } catch (error) { setPreview(null); setResult(error instanceof Error ? error.message : "Release unavailable."); }
    finally { setBusy(false); }
  }
  return <main className="page-container" style={{ paddingTop: 40, paddingBottom: 60 }}>
    <Link href="/admin/series">← Series administration</Link>
    <h1>Wine Down Wednesday · 2027 programme release</h1>
    <p>SuperAdmin only. Preview the existing session before applying its approved dates, EN/ES/PT artwork and copy, featured wines, and session-specific sale window. W01 is excluded. Changes are transactional and the previous session state is retained in the audit log.</p>
    <label htmlFor="week">Event</label>{" "}
    <select id="week" value={week} disabled={busy} onChange={event => { setWeek(event.target.value); setPreview(null); setResult(""); }}>
      {WDW_PROGRAMME.map(event => <option key={event.week} value={event.week}>{event.week} · {event.titles[0]} · {event.date}</option>)}
    </select>{" "}
    <button disabled={busy} onClick={() => void run("preview")}>Preview only</button>{" "}
    <button disabled={busy || preview?.kind !== "programme"} onClick={() => void run("apply")}>Apply approved programme to this event</button>
    <p>Wine photographs and supporting text can be updated separately, including after tickets have sold. This does not reschedule the event or change its ticket products.</p>
    <button disabled={busy} onClick={() => void run("preview-media")}>Preview wine imagery</button>{" "}
    <button disabled={busy || preview?.kind !== "media"} onClick={() => void run("apply-media")}>Apply approved wine imagery</button>
    <pre role="status" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", background: "#fff", padding: 20, marginTop: 24 }}>{busy ? "Working…" : result}</pre>
    {preview?.publicPath && <Link href={preview.publicPath}>Open dedicated event page</Link>}
  </main>;
}
