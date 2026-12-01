import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/session";
import { requireSameOrigin, sendPayoutPush } from "@/server/notifications/push";
export async function POST(req: Request) {
  try {
    requireSameOrigin(req);
    const { userId } = await requireSession();
    const audit = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      if (await tx.auditLog.count({ where: { actorId: userId, action: "notifications.push.test_requested", createdAt: { gte: new Date(Date.now() - 3600_000) } } }) >= 3) throw new Error("Test limit reached");
      return tx.auditLog.create({ data: { actorId: userId, action: "notifications.push.test_requested" } });
    });
    const accepted = await sendPayoutPush(userId, audit.id);
    await prisma.auditLog.create({ data: { actorId: userId, action: "notifications.push.test_result", metadata: { accepted, requestId: audit.id } } });
    return NextResponse.json({ message: accepted ? "Push service accepted your test. Check this device’s notifications; acceptance does not confirm display." : "No device accepted the test. Check browser permission and re-enable this device." }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Test unavailable or hourly limit reached." }, { status: 400 }); }
}
