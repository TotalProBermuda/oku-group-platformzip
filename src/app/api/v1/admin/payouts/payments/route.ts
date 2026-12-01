import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { requireAdminRoles } from "@/server/auth/adminGuard";
import { listPayments, listUnbatchedAllocations, paymentAction, preparePayments, prepareAllocationPayment } from "@/server/payouts/paymentInstructions";

export const dynamic = "force-dynamic";
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("prepare"), batchId: z.string().min(1).max(100) }),
  z.object({ action: z.literal("prepareAllocation"), allocationId: z.string().min(1).max(100) }),
  z.object({ action: z.enum(["reprepare", "approve", "submit", "settle", "fail", "reveal"]), id: z.string().min(1).max(100), bankReference: z.string().max(200).default(""), evidence: z.string().max(2000).default(""), matchedAmountCents: z.number().int().positive().optional(), valueDate: z.string().max(40).optional() }),
]);
function failure(e: unknown) {
  const status = e && typeof e === "object" && "status" in e ? Number(e.status) : e instanceof z.ZodError ? 400 : 409;
  const databaseError = e && typeof e === "object" && "code" in e && String(e.code).startsWith("P");
  return NextResponse.json({ error: databaseError ? "Payment could not be recorded. Refresh and retry; contact Finance support if this persists." : e instanceof Error ? e.message : "Payment action failed." }, { status: [400, 401, 403, 409].includes(status) ? status : 500, headers: { "Cache-Control": "no-store" } });
}
export async function GET(req: Request) {
  try {
    await requireAdminRoles(req, ["SUPERADMIN", "ADMIN_FINANCE"]);
    return NextResponse.json({ payments: await listPayments(), allocations: await listUnbatchedAllocations() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return failure(e); }
}
export async function POST(req: Request) {
  try {
    const { userId } = await requireAdminRoles(req, ["SUPERADMIN", "ADMIN_FINANCE"]);
    const body = Body.parse(await req.json());
    const result = body.action === "prepare" ? { count: await preparePayments(body.batchId, userId) } : body.action === "prepareAllocation" ? { id: await prepareAllocationPayment(body.allocationId, userId) } : await paymentAction(body.id, userId, body.action, body.bankReference, body.evidence, body.matchedAmountCents, body.valueDate);
    return NextResponse.json({ ok: true, result }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return failure(e); }
}
