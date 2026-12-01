import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/session";
import { prisma } from "@/lib/prisma";
import { endpointHash, pushConfiguration, requireSameOrigin, savePushSubscription } from "@/server/notifications/push";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  try {
    const { userId } = await requireSession();
    const devices = await prisma.pushSubscription.findMany({ where: { userId }, select: { endpointHash: true } });
    return NextResponse.json({ publicKey: (await pushConfiguration()).publicKey, deviceHashes: devices.map(d => d.endpointHash) }, { headers });
  } catch { return NextResponse.json({ error: "Push setup unavailable. Email remains available." }, { status: 503, headers }); }
}
export async function POST(req: Request) {
  try {
    requireSameOrigin(req);
    const { userId } = await requireSession();
    await savePushSubscription(userId, await req.json());
    return NextResponse.json({ ok: true }, { headers });
  } catch { return NextResponse.json({ error: "Could not register this device. Email remains available." }, { status: 400, headers }); }
}
export async function DELETE(req: Request) {
  try {
    requireSameOrigin(req);
    const { userId } = await requireSession();
    const { endpoint } = await req.json();
    if (typeof endpoint !== "string" || endpoint.length > 4096) throw new Error("Invalid endpoint");
    await prisma.pushSubscription.deleteMany({ where: { userId, endpointHash: endpointHash(endpoint) } });
    await prisma.auditLog.create({ data: { actorId: userId, action: "notifications.push.opted_out", metadata: { endpointHash: endpointHash(endpoint) } } });
    return NextResponse.json({ ok: true }, { headers });
  } catch { return NextResponse.json({ error: "Could not remove device." }, { status: 400, headers }); }
}
