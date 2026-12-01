import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
const { sendPush, sendEmail } = vi.hoisted(() => ({ sendPush: vi.fn(), sendEmail: vi.fn() }));
vi.mock("@/server/notifications/push", async importOriginal => ({ ...await importOriginal<typeof import("@/server/notifications/push")>(), sendPayoutPush: sendPush }));
vi.mock("@/server/invitation/resend", () => ({ getResendClient: async () => ({ client: { emails: { send: sendEmail } }, fromEmail: "events@okuhospitalitygroup.com" }) }));
import { prisma } from "@/lib/prisma";
import { requestPayoutSetup } from "@/server/notifications/payoutReminder";
import { savePushSubscription, pushConfiguration } from "@/server/notifications/push";
const safe = process.env.CI === "true" && /^postgres(?:ql)?:\/\/[^/]*@(127\.0\.0\.1|localhost):\d+\/oku_payout_ci(?:\?|$)/.test(process.env.DATABASE_URL ?? "");
describe.skipIf(!safe)("durable payout reminders with real PostgreSQL", () => {
  let userId: string;
  const previousKey = process.env.APP_ENCRYPTION_KEY;
  beforeAll(async () => {
    process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    userId = (await prisma.user.create({ data: { email: `push-ci-${Date.now()}@example.test`, name: "CI reminder recipient", referralActor: { create: { actorType: "TOUR_GUIDE", displayName: "CI" } } }, select: { id: true } })).id;
  });
  afterAll(async () => {
    if (userId) { await prisma.notification.deleteMany({ where: { userId } }); await prisma.referralActor.deleteMany({ where: { userId } }); await prisma.pushSubscription.deleteMany({ where: { userId } }); await prisma.beneficiaryProfile.deleteMany({ where: { userId } }); await prisma.auditLog.deleteMany({ where: { actorId: userId } }); await prisma.user.delete({ where: { id: userId }, select: { id: true } }); }
    await prisma.pushConfiguration.deleteMany({ where: { id: "v1" } });
    if (previousKey === undefined) delete process.env.APP_ENCRYPTION_KEY; else process.env.APP_ENCRYPTION_KEY = previousKey;
  });
  it("encrypts device credentials, retains stable VAPID keys, falls back to email, and deduplicates concurrent requests", async () => {
    const [firstKey, concurrentKey] = await Promise.all([pushConfiguration(), pushConfiguration()]); expect(concurrentKey.publicKey).toBe(firstKey.publicKey);
    expect(firstKey.privateKeyEncrypted).toContain(".");
    const subscription = { endpoint: "https://fcm.googleapis.com/ci-private-endpoint", keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) } };
    await savePushSubscription(userId, subscription);
    const stored = await prisma.pushSubscription.findFirstOrThrow({ where: { userId } });
    expect(stored.subscriptionEncrypted).not.toContain(subscription.endpoint);
    sendPush.mockResolvedValue(0); sendEmail.mockResolvedValue({ data: { id: "ci-email" }, error: null });
    await Promise.all([requestPayoutSetup(userId, userId), requestPayoutSetup(userId, userId)]);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(await prisma.notification.count({ where: { userId } })).toBe(1);
    const email = await prisma.notificationDelivery.findFirstOrThrow({ where: { notification: { userId }, channel: "EMAIL" } });
    expect(email.status).toBe("ACCEPTED");
    await requestPayoutSetup(userId, userId); expect(sendEmail).toHaveBeenCalledTimes(1);
    await prisma.beneficiaryProfile.create({ data: { userId, banescoAccountLast4: "1234", bankReadinessStatus: "READY_FOR_REVIEW" } });
    await expect(requestPayoutSetup(userId, userId)).rejects.toThrow(/does not need/);
    await prisma.user.update({ where: { id: userId }, data: { status: "SUSPENDED" }, select: { id: true } });
    await expect(requestPayoutSetup(userId, userId)).rejects.toThrow(/does not need/);
  });
});
