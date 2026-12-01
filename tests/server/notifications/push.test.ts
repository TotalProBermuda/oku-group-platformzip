import { beforeEach, describe, expect, it, vi } from "vitest";
const { db, send } = vi.hoisted(() => ({ db: { user: { findUnique: vi.fn() }, pushSubscription: { findMany: vi.fn(), deleteMany: vi.fn() }, pushConfiguration: { findUnique: vi.fn() } }, send: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("web-push", () => ({ sendNotification: send }));
vi.mock("@/server/security/encryption", () => ({ decryptSecret: (s: string) => s, encryptSecret: (s: string) => s }));
import { validPushEndpoint, PushInput, requireSameOrigin, sendPayoutPush } from "@/server/notifications/push";
const subscription = { endpoint: "https://fcm.googleapis.com/push/secret", keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) } };
beforeEach(() => {
  vi.clearAllMocks(); db.user.findUnique.mockResolvedValue({ status: "ACTIVE" });
  db.pushSubscription.findMany.mockResolvedValue([{ id: "device", subscriptionEncrypted: JSON.stringify(subscription) }]);
  db.pushConfiguration.findUnique.mockResolvedValue({ publicKey: "public", privateKeyEncrypted: "private" }); send.mockResolvedValue({ statusCode: 201 });
});
describe("device push boundary", () => {
  it("accepts browser push providers and rejects SSRF, credentials and lookalike hosts", () => {
    for (const endpoint of ["http://fcm.googleapis.com/a", "https://localhost/a", "https://fcm.googleapis.com.evil.test/a", "https://user@fcm.googleapis.com/a", "https://fcm.googleapis.com:444/a", "file:///tmp/a"]) expect(validPushEndpoint(endpoint)).toBe(false);
    for (const endpoint of [subscription.endpoint, "https://updates.push.services.mozilla.com/wpush/a", "https://web.push.apple.com/a"]) expect(validPushEndpoint(endpoint)).toBe(true);
    expect(PushInput.safeParse({ ...subscription, keys: { ...subscription.keys, auth: "bad" } }).success).toBe(false);
  });
  it("rejects cross-site registration", () => {
    expect(() => requireSameOrigin(new Request("https://www.okuhospitalitygroup.com/api/v1/me/push", { headers: { origin: "https://evil.test" } }))).toThrow();
    expect(() => requireSameOrigin(new Request("https://www.okuhospitalitygroup.com/api/v1/me/push", { headers: { origin: "https://www.okuhospitalitygroup.com" } }))).not.toThrow();
  });
  it("accepts the configured public origin behind Replit without trusting forwarded hosts", () => {
    const previous = process.env.APP_BASE_URL;
    process.env.APP_BASE_URL = "https://www.okuhospitalitygroup.com";
    try {
      expect(() => requireSameOrigin(new Request("http://0.0.0.0:5000/api/v1/me/push", { headers: { origin: "https://www.okuhospitalitygroup.com" } }))).not.toThrow();
      expect(() => requireSameOrigin(new Request("http://0.0.0.0:5000/api/v1/me/push", { headers: { origin: "https://evil.test", "x-forwarded-host": "evil.test" } }))).toThrow();
    } finally { if (previous === undefined) delete process.env.APP_BASE_URL; else process.env.APP_BASE_URL = previous; }
  });
  it("sends a fixed secure link with no account/earnings details and bounded timeout", async () => {
    expect(await sendPayoutPush("user", "notification")).toBe(1);
    expect(JSON.parse(send.mock.calls[0][1])).toMatchObject({ url: "/my/beneficiary", notificationId: "notification" });
    expect(send.mock.calls[0][2]).toMatchObject({ timeout: 6000, TTL: 3600 });
  });
  it("removes expired subscriptions but retains temporary provider failures", async () => {
    send.mockRejectedValue({ statusCode: 410 }); expect(await sendPayoutPush("user", "n")).toBe(0);
    expect(db.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: "device", userId: "user" } });
    db.pushSubscription.deleteMany.mockClear(); send.mockRejectedValue({ statusCode: 503 });
    expect(await sendPayoutPush("user", "n")).toBe(0); expect(db.pushSubscription.deleteMany).not.toHaveBeenCalled();
  });
  it("does not deliver for suspended users or absent opt-in", async () => {
    db.user.findUnique.mockResolvedValue({ status: "SUSPENDED" }); expect(await sendPayoutPush("user", "n")).toBe(0); expect(send).not.toHaveBeenCalled();
    db.user.findUnique.mockResolvedValue({ status: "ACTIVE" }); db.pushSubscription.findMany.mockResolvedValue([]);
    expect(await sendPayoutPush("user", "n")).toBe(0); expect(send).not.toHaveBeenCalled();
  });
});
