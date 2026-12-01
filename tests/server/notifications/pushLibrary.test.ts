import { expect, it } from "vitest";
import { createECDH, randomBytes } from "node:crypto";
import * as webpush from "web-push";
it("builds an encrypted VAPID request using the installed library without network access", () => {
  const keys = webpush.generateVAPIDKeys();
  const device = createECDH("prime256v1"); device.generateKeys();
  const request = webpush.generateRequestDetails({ endpoint: "https://fcm.googleapis.com/push/test", keys: { p256dh: device.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") } }, JSON.stringify({ url: "/my/beneficiary" }), { vapidDetails: { subject: "mailto:events@okuhospitalitygroup.com", ...keys }, TTL: 3600 });
  expect(request.method).toBe("POST");
  expect(request.headers.Authorization).toMatch(/^vapid /);
  expect(request.body?.toString()).not.toContain("/my/beneficiary");
});
