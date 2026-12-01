"use client";
import { useEffect, useState } from "react";

export default function PushNotificationSetup() {
  const [message, setMessage] = useState("Enable device reminders for payout setup. Email is retained as a backup.");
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
    setBusy(true);
    try {
      if (await Notification.requestPermission() !== "granted") { setMessage("Device notifications are not enabled. We will use email and your portal reminder."); return; }
      const response = await fetch("/api/v1/me/push", { cache: "no-store" });
      const config = await response.json();
      if (!response.ok || !config.publicKey) throw new Error("Unavailable");
      const registration = await navigator.serviceWorker.register("/payout-push-sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(config.publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - config.publicKey.length % 4) % 4)), c => c.charCodeAt(0));
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const saved = await fetch("/api/v1/me/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription.toJSON()) });
      if (!saved.ok) throw new Error("Registration failed");
      setEnabled(true); setMessage("This device is enabled. Email remains a backup. You can disable device reminders here.");
    } catch { setMessage("This device could not be enabled. Email and the portal reminder remain available."); }
    finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true);
    try {
      const r = await navigator.serviceWorker.getRegistration("/"); const s = await r?.pushManager.getSubscription();
      if (s) {
        const response = await fetch("/api/v1/me/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: s.endpoint }) });
        if (!response.ok) throw new Error("Removal failed");
        await s.unsubscribe();
      }
      setEnabled(false); setMessage("Device reminders disabled. Email remains available.");
    } catch { setMessage("Could not disable this device. Please try again."); } finally { setBusy(false); }
  }
  async function test() {
    setBusy(true);
    try {
      const response = await fetch("/api/v1/me/push/test", { method: "POST" });
      const result = await response.json(); setMessage(result.message ?? result.error);
    } catch { setMessage("Test unavailable. Email remains available."); } finally { setBusy(false); }
  }
  return <section style={{ border: "1px solid #ddd", borderRadius: 10, padding: 16, margin: "16px 0" }}>
    <strong>Payout notifications</strong><p role="status">{message}</p>
    {supported ? <button type="button" disabled={busy} onClick={enabled ? disable : enable}>{busy ? "Updating…" : enabled ? "Disable device reminders" : "Enable device reminders"}</button> : <p>On iPhone or iPad, add this portal to your Home Screen, open it there, then enable notifications. Unsupported browsers will use email.</p>}
    {enabled && <button type="button" disabled={busy} onClick={test} style={{ marginLeft: 12 }}>Send test notification</button>}
    <p style={{ fontSize: 12 }}>Only a secure sign-in link appears in reminders. No bank account information is sent to your lock screen.</p>
  </section>;
}
