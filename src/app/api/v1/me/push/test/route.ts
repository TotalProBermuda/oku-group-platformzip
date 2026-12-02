import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/session";
import { requireSameOrigin, sendPayoutPush } from "@/server/notifications/push";
import { getResendClient } from "@/server/invitation/resend";
export async function POST(req: Request) {
  try {
    requireSameOrigin(req);
    const { userId, session } = await requireSession();
    const audit = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      if (await tx.auditLog.count({ where: { actorId: userId, action: "notifications.push.test_requested", createdAt: { gte: new Date(Date.now() - 3600_000) } } }) >= 3) throw new Error("Test limit reached");
      return tx.auditLog.create({ data: { actorId: userId, action: "notifications.push.test_requested" } });
    });
    const accepted = await sendPayoutPush(userId, audit.id);
    let emailAccepted = false;
    try {
      const { client, fromEmail } = await getResendClient();
      if (!session.user.email || fromEmail.includes("onboarding@resend.dev")) throw new Error("Verified sender/recipient required");
      const result = await client.emails.send({ from: fromEmail, to: session.user.email, subject: "Your OKÜ payout reminder test", text: "This is the email backup for your requested device notification test.\n\nYour secure payout setup is here:\nhttps://www.okuhospitalitygroup.com/my/beneficiary\n\nNever send bank details by email or chat. This test does not create or authorize a payment.\n\nOKÜ Finance" }, { idempotencyKey: `push-test-${audit.id}` });
      emailAccepted = !result.error;
    } catch { /* Explicit failure shown below; never log account/subscription data. */ }
    await prisma.auditLog.create({ data: { actorId: userId, action: "notifications.push.test_result", metadata: { accepted, emailAccepted, requestId: audit.id } } });
    const pushMessage = accepted ? "Push service accepted your test. Check this device’s notifications; acceptance does not confirm display." : "No device accepted the test. Check browser permission and re-enable this device.";
    return NextResponse.json({ accepted, emailAccepted, message: `${pushMessage} Email backup: ${emailAccepted ? "accepted by provider" : "unavailable or rejected"}.` }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Test unavailable or hourly limit reached." }, { status: 400 }); }
}
