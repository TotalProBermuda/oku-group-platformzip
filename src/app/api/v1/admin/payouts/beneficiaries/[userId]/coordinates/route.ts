import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { prisma } from "@/lib/prisma";
import { requireAdminRoles } from "@/server/auth/adminGuard";
import { decryptSecret } from "@/server/security/encryption";
export const dynamic = "force-dynamic";
export async function POST(req: Request, ctx: { params: Promise<{ userId: string }> }) {
  try {
    const { userId: actorId } = await requireAdminRoles(req, ["SUPERADMIN", "ADMIN_FINANCE"]);
    const { userId } = await ctx.params;
    const { reason } = z.object({ reason: z.string().trim().min(10).max(300) }).parse(await req.json());
    const result = await prisma.$transaction(async tx => {
      const b = await tx.beneficiaryProfile.findUnique({ where: { userId }, include: { user: { select: { status: true } } } });
      if (!b || b.user.status !== "ACTIVE" || !["OKU_APPROVED", "AWAITING_BANK_CONFIRMATION", "BANK_READY"].includes(b.bankReadinessStatus) || b.complianceHoldReason || !b.banescoAccountNumberEncrypted) throw new Error("Finance must approve this active beneficiary before bank-registration details can be viewed.");
      await tx.auditLog.create({ data: { actorId, action: "beneficiary.coordinates.viewed_for_bank_registration", metadata: { userId, reason, beneficiaryVersion: b.updatedAt.toISOString() } } });
      return { accountNumber: decryptSecret(b.banescoAccountNumberEncrypted) };
    });
    return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const status = e && typeof e === "object" && "status" in e ? Number(e.status) : 400;
    return NextResponse.json({ error: "Cannot disclose bank coordinates. Finance access, a documented purpose and an approved active beneficiary are required." }, { status: [401, 403].includes(status) ? status : 400, headers: { "Cache-Control": "no-store" } });
  }
}
