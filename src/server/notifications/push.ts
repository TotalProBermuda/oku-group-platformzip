import { createHash } from "node:crypto";
import * as webpush from "web-push";
import { z } from "zod/v3";
import { prisma } from "@/lib/prisma";
import { encryptSecret, decryptSecret } from "@/server/security/encryption";

// Subscription endpoints are capabilities. Never expose them in admin lists/logs,
// or allow a submitted URL to turn the delivery service into an SSRF proxy.
export function validPushEndpoint(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].some(h => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch { return false; }
}
export const PushInput = z.object({
  endpoint: z.string().max(4096).refine(validPushEndpoint),
  keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}={0,2}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}={0,2}$/) }),
}).strip();
export const endpointHash = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

export function requireSameOrigin(req: Request) {
  // Self-hosted Next.js may construct req.url from its internal bind address.
  // Compare against the configured public origin, never a forwarded Host value.
  const configured = process.env.APP_BASE_URL || process.env.NEXTAUTH_URL;
  const expected = new URL(configured || req.url).origin;
  if (req.headers.get("origin") !== expected) throw new Error("Same-origin request required");
}

export async function pushConfiguration() {
  const found = await prisma.pushConfiguration.findUnique({ where: { id: "v1" } });
  if (found) return found;
  const keys = webpush.generateVAPIDKeys();
  // Concurrent first subscriptions keep one stable key, never rotate it on boot.
  await prisma.pushConfiguration.createMany({ skipDuplicates: true, data: [{
    id: "v1", publicKey: keys.publicKey, privateKeyEncrypted: encryptSecret(keys.privateKey),
  }] });
  return prisma.pushConfiguration.findUniqueOrThrow({ where: { id: "v1" } });
}

export async function savePushSubscription(userId: string, input: unknown) {
  const subscription = PushInput.parse(input);
  const hash = endpointHash(subscription.endpoint);
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const existing = await tx.pushSubscription.findUnique({ where: { endpointHash: hash } });
    if (!existing && await tx.pushSubscription.count({ where: { userId } }) >= 5) throw new Error("Remove an old device before adding another");
    // A shared browser's subscription belongs only to its current signed-in user.
    await tx.pushSubscription.upsert({ where: { endpointHash: hash }, create: {
      userId, endpointHash: hash, subscriptionEncrypted: encryptSecret(JSON.stringify(subscription)),
    }, update: { userId, subscriptionEncrypted: encryptSecret(JSON.stringify(subscription)) } });
    await tx.auditLog.create({ data: { actorId: userId, action: existing?.userId === userId ? "notifications.push.refreshed" : "notifications.push.opted_in", metadata: { endpointHash: hash, consentVersion: "oku-payout-reminders-v1" } } });
  });
}

export async function sendPayoutPush(userId: string, notificationId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  if (user?.status !== "ACTIVE") return 0;
  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
  if (!subscriptions.length) return 0;
  const config = await pushConfiguration();
  const vapidDetails = { subject: "mailto:events@okuhospitalitygroup.com", publicKey: config.publicKey, privateKey: decryptSecret(config.privateKeyEncrypted) };
  const results = await Promise.all(subscriptions.map(async s => {
    try {
      const subscription = PushInput.parse(JSON.parse(decryptSecret(s.subscriptionEncrypted)));
      await webpush.sendNotification(subscription, JSON.stringify({ title: "Complete your OKÜ payout setup", body: "Sign in to add your receiving bank securely. Never send bank details by chat or email.", url: "/my/beneficiary", notificationId }), { vapidDetails, timeout: 6000, TTL: 3600, topic: "oku-payout-setup", urgency: "normal" });
      return 1;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await prisma.pushSubscription.deleteMany({ where: { id: s.id, userId } });
      // Do not log provider errors: they can contain secret subscription URLs.
      return 0;
    }
  }));
  return results.reduce<number>((a, b) => a + b, 0);
}
