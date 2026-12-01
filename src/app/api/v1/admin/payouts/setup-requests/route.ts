import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { prisma } from "@/lib/prisma";
import { requireAdminRoles } from "@/server/auth/adminGuard";
import { payoutRoster } from "@/server/beneficiaries/payoutRoster";
import { getResendClient } from "@/server/invitation/resend";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    await requireAdminRoles(req, ["SUPERADMIN", "ADMIN_FINANCE"]);
    return NextResponse.json({ roster: await payoutRoster() }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Finance access required." }, { status: 403 }); }
}
export async function POST(req: Request) {
  try {
    const { userId: actorId } = await requireAdminRoles(req, ["SUPERADMIN", "ADMIN_FINANCE"]);
    const { userId } = z.object({ userId: z.string().min(1).max(100) }).parse(await req.json());
    const recipient = (await payoutRoster()).find(r => r.userId === userId);
    if (!recipient || recipient.status === "BANK_READY") return NextResponse.json({ error: "Select an active real earner who needs payout setup." }, { status: 400 });
    const day = new Date().toISOString().slice(0, 10);
    const key = `payout-setup-${userId}-${day}`;
    const reservation = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const existing = await tx.notification.findFirst({ where: { userId, title: "Complete your payout setup", createdAt: { gte: new Date(`${day}T00:00:00Z`) } } });
      if (existing) return existing;
      const n = await tx.notification.create({ data: { userId, title: "Complete your payout setup", body: "Add your bank details securely in your OKÜ account. Never send account details by email or chat. Finance reviews the receiving bank and transfer route before payment.", href: "/my/beneficiary" } });
      await tx.auditLog.create({ data: { actorId, action: "beneficiary.setup.requested", metadata: { userId, notificationId: n.id, key } } });
      return n;
    });
    try {
      const { client, fromEmail } = await getResendClient();
      if (fromEmail.includes("onboarding@resend.dev")) throw new Error("Verified sender required");
      const result = await client.emails.send({ from: fromEmail, to: recipient.email, subject: "Complete your OKÜ payout setup", text: "Please complete your commission payout setup in your secure OKÜ account:\n\nhttps://www.okuhospitalitygroup.com/my/beneficiary\n\nSign in using your existing account. Never email or message your bank account details. Finance will review your receiving bank and confirm the available transfer route before payment. Your referrals remain attributed while setup is incomplete.\n\nOKÜ Finance" }, { idempotencyKey: key });
      if (result.error) throw new Error("Email provider rejected request");
      await prisma.auditLog.create({ data: { actorId, action: "beneficiary.setup.email_sent", metadata: { userId, notificationId: reservation.id, providerId: result.data?.id, key } } });
      return NextResponse.json({ ok: true, message: "Portal notification created and email accepted by the email provider. This does not confirm inbox delivery." });
    } catch {
      await prisma.auditLog.create({ data: { actorId, action: "beneficiary.setup.email_failed", metadata: { userId, notificationId: reservation.id, key } } });
      return NextResponse.json({ ok: true, message: "Portal notification created. Email unavailable or rejected; retry after sender configuration is verified." });
    }
  } catch { return NextResponse.json({ error: "Could not request payout setup. Finance access and a valid recipient are required." }, { status: 400 }); }
}
