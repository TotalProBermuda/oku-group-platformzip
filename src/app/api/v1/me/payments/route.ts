import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth/session";
import { listPayments } from "@/server/payouts/paymentInstructions";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { userId } = await requireSession();
    const payments = await listPayments(userId);
    return NextResponse.json({ payments: payments.map(({ events, ...p }) => ({ ...p, events: events.filter(e => e.action !== "COORDINATES_VIEWED").map(e => ({ action: e.action, occurredAt: e.occurredAt, bankReference: e.bankReference })) })) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Sign in to view payments." }, { status: 401 }); }
}
