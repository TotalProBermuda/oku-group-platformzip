// Notification-only worker. No fetch handler, offline cache, or checkout interception.
self.addEventListener("push", event => {
  let payload;
  try { payload = event.data.json(); } catch { return; }
  event.waitUntil(self.registration.showNotification("Complete your OKÜ payout setup", {
    body: "Sign in to add your receiving bank securely. Never send bank details by chat or email.",
    tag: "oku-payout-setup", data: { url: "/my/beneficiary", notificationId: payload.notificationId },
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  // Fixed same-origin authenticated destination; no provider-controlled redirects.
  event.waitUntil(clients.openWindow(new URL("/my/beneficiary", self.location.origin).href));
});
