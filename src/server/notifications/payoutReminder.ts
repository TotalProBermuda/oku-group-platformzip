import { prisma } from "@/lib/prisma";
import { payoutRoster } from "@/server/beneficiaries/payoutRoster";
import { needsPayoutSetup } from "@/lib/payoutSetupReminder";
import { sendPayoutPush } from "./push";
import { getResendClient } from "@/server/invitation/resend";

// Durable per-channel claim. Concurrent clicks cannot send the same reminder.
// A crashed delivery can be retried after the lease. Email retries use the same
// provider idempotency key; push retries collapse to the same notification tag.
async function deliver(notificationId: string, channel: string, send: () => Promise<number>) {
  await prisma.notificationDelivery.createMany({ data: [{ notificationId, channel }], skipDuplicates: true });
  const row = await prisma.notificationDelivery.findUniqueOrThrow({ where: { notificationId_channel: { notificationId, channel } } });
  if (row.status === "ACCEPTED") return { status: row.status, acceptedCount: row.acceptedCount };
  if (row.attempts >= 3) return { status: row.status === "SENDING" ? "IN_PROGRESS" : "RETRY_LIMIT", acceptedCount: row.acceptedCount };
  const claimed = await prisma.notificationDelivery.updateMany({ where: { id: row.id, attempts: { lt: 3 }, OR: [{ status: { in: ["PENDING", "FAILED", "UNAVAILABLE"] } }, { status: "SENDING", updatedAt: { lt: new Date(Date.now() - 120_000) } }] }, data: { status: "SENDING", attempts: { increment: 1 } } });
  if (!claimed.count) return { status: "IN_PROGRESS", acceptedCount: 0 };
  try {
    const count = await send();
    const status = count ? "ACCEPTED" : "UNAVAILABLE";
    await prisma.notificationDelivery.update({ where: { id: row.id }, data: { status, acceptedCount: count } });
    return { status, acceptedCount: count };
  } catch {
    await prisma.notificationDelivery.update({ where: { id: row.id }, data: { status: "FAILED" } });
    return { status: "FAILED", acceptedCount: 0 };
  }
}

export async function requestPayoutSetup(userId: string, actorId: string) {
  const recipient = (await payoutRoster()).find(r => r.userId === userId);
  if (!recipient || !needsPayoutSetup(recipient)) throw new Error("Recipient does not need bank details");
  const day = new Date().toISOString().slice(0, 10);
  const key = `payout-setup-${userId}-${day}`;
  const notification = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const existing = await tx.notification.findFirst({ where: { userId, title: "Complete your payout setup", createdAt: { gte: new Date(`${day}T00:00:00Z`) } } });
    if (existing) return existing;
    const created = await tx.notification.create({ data: { userId, title: "Complete your payout setup", body: "Add your receiving bank details securely in your OKÜ account. Never send them by email or chat. Finance must review the bank before payment.", href: "/my/beneficiary" } });
    await tx.auditLog.create({ data: { actorId, action: "beneficiary.setup.requested", metadata: { userId, notificationId: created.id, key } } });
    return created;
  });
  const push = await deliver(notification.id, "WEB_PUSH", () => sendPayoutPush(userId, notification.id));
  // Always retain email backup: provider acceptance of push is not evidence
  // that a device displayed it or that a person saw it. One email per UTC day.
  const email = await deliver(notification.id, "EMAIL", async () => {
    const { client, fromEmail } = await getResendClient();
    if (fromEmail.includes("onboarding@resend.dev")) throw new Error("Verified sender required");
    const result = await client.emails.send({ from: fromEmail, to: recipient.email, subject: "Complete your OKÜ payout setup", text: "Please complete your commission payout setup in your secure OKÜ account:\n\nhttps://www.okuhospitalitygroup.com/my/beneficiary\n\nSign in using your existing account and add your receiving bank details. Never email or message bank details. Finance will review your bank and transfer route before payment. Your referrals remain attributed while setup is incomplete.\n\nYou can enable optional device reminders inside the portal. This email is the backup for people who cannot receive or may miss a push notification.\n\nOKÜ Finance" }, { idempotencyKey: key });
    if (result.error) throw new Error("Email rejected");
    return 1;
  });
  await prisma.auditLog.create({ data: { actorId, action: "beneficiary.setup.delivery_attempted", metadata: { userId, notificationId: notification.id, push: push.status, email: email.status } } });
  return { userId, push, email, message: `Portal reminder saved. Push: ${push.status.toLowerCase()}; email backup: ${email.status.toLowerCase()}. Acceptance is not confirmation that the message was read.` };
}
