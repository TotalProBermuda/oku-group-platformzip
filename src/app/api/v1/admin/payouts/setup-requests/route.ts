import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { requireAdminRoles } from "@/server/auth/adminGuard";
import { payoutRoster } from "@/server/beneficiaries/payoutRoster";
import { requestPayoutSetup } from "@/server/notifications/payoutReminder";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    await requireAdminRoles(req, ["SUPERADMIN", "ADMIN_FINANCE"]);
    return NextResponse.json({ roster: await payoutRoster() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = (error as { status?: number }).status;
    return NextResponse.json({ error: status === 401 || status === 403 ? "Finance access required." : "Could not load payout coverage. Please retry." }, { status: status === 401 || status === 403 ? status : 500 });
  }
}
export async function POST(req: Request) {
  try {
    const { userId: actorId } = await requireAdminRoles(req, ["SUPERADMIN", "ADMIN_FINANCE"]);
    const { userId } = z.object({ userId: z.string().min(1).max(100) }).parse(await req.json());
    return NextResponse.json({ ok: true, ...await requestPayoutSetup(userId, actorId) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Could not request payout setup. Finance access and a valid recipient are required." }, { status: 400 }); }
}
