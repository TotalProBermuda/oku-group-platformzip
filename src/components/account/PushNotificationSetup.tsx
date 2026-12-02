"use client";
import { useEffect, useState } from "react";
import { usePayoutCopy, type PayoutCopyKey } from "@/i18n/usePayoutCopy";

export default function PushNotificationSetup() {
  const { p } = usePayoutCopy();
  const [message, setMessage] = useState<PayoutCopyKey>("pushIntro");
  const [testResult, setTestResult] = useState<{pushAccepted: boolean; emailAccepted: boolean} | null>(null);
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setSupported("serviceWorker" in navigator && "PushManager" in window && "Notification" in window);
    // Never request notification permission without the user's button click.
    if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration("/").then(async r => {
      const s = await r?.pushManager.getSubscription();
      if (s && Notification.permission === "granted") {
        // Read status only. A different account on a shared device must explicitly
        // click Enable before this subscription is rebound to that account.
        const config = await fetch("/api/v1/me/push", { cache: "no-store" }).then(res => res.json());
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s.endpoint))), b => b.toString(16).padStart(2, "0")).join("");
        setEnabled(config.deviceHashes?.includes(hash) === true);
      }
    }).catch(() => {});
  }, []);
  async function enable() {
    setTestResult(null);
    setBusy(true);
    try {
      if (await Notification.requestPermission() !== "granted") { setMessage("pushDenied"); return; }
      const response = await fetch("/api/v1/me/push", { cache: "no-store" });
      const config = await response.json();
      if (!response.ok || !config.publicKey) throw new Error("Unavailable");
      const registration = await navigator.serviceWorker.register("/payout-push-sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(config.publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - config.publicKey.length % 4) % 4)), c => c.charCodeAt(0));
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const saved = await fetch("/api/v1/me/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription.toJSON()) });
      if (!saved.ok) throw new Error("Registration failed");
      setEnabled(true); setMessage("pushEnabled");
    } catch { setMessage("pushError"); }
    finally { setBusy(false); }
  }
  async function disable() {
    setTestResult(null);
    setBusy(true);
    try {
      const r = await navigator.serviceWorker.getRegistration("/"); const s = await r?.pushManager.getSubscription();
      if (s) {
        const response = await fetch("/api/v1/me/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: s.endpoint }) });
        if (!response.ok) throw new Error("Removal failed");
        await s.unsubscribe();
      }
      setEnabled(false); setMessage("pushDisabled");
    } catch { setMessage("pushDisableError"); } finally { setBusy(false); }
  }
  async function test() {
    setTestResult(null);
    setBusy(true);
    try {
      const response = await fetch("/api/v1/me/push/test", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error("Test failed");
      setTestResult({pushAccepted: result.accepted > 0, emailAccepted: result.emailAccepted === true});
    } catch { setMessage("pushTestError"); } finally { setBusy(false); }
  }
  return <section style={{ border: "1px solid #ddd", borderRadius: 10, padding: 16, margin: "16px 0" }}>
    <strong>{p("pushTitle")}</strong><p role="status">{testResult ? `${p(testResult.pushAccepted ? "pushAccepted" : "pushNotAccepted")} ${p("emailBackup")}: ${p(testResult.emailAccepted ? "emailAccepted" : "emailFailed")}.` : p(message)}</p>
    {supported ? <button type="button" disabled={busy} onClick={enabled ? disable : enable}>{busy ? p("updating") : enabled ? p("pushDisable") : p("pushEnable")}</button> : <p>{p("pushUnsupported")}</p>}
    {enabled && <button type="button" disabled={busy} onClick={test} style={{ marginLeft: 12 }}>{p("pushTest")}</button>}
    <p style={{ fontSize: 12 }}>{p("pushPrivacy")}</p>
  </section>;
}
