import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { prepareAllocationPayment, paymentAction, listPayments } from "@/server/payouts/paymentInstructions";
import { upsertOwnProfile } from "@/server/beneficiaries/beneficiaryService";
import { payoutRoster } from "@/server/beneficiaries/payoutRoster";

// Never seed or mutate a remote/production database. CI provisions this DB.
const safe = process.env.CI === "true" && /^postgres(?:ql)?:\/\/[^/]*@(127\.0\.0\.1|localhost):\d+\/oku_payout_ci(?:\?|$)/.test(process.env.DATABASE_URL ?? "");
describe.skipIf(!safe)("real PostgreSQL payout lifecycle", () => {
  const prefix = `payout-ci-${Date.now()}`;
  let userId: string, allocationId: string, venueId: string, tableId: string, ruleId: string, instructionId: string;
  const previousKey = process.env.APP_ENCRYPTION_KEY;
  beforeAll(async () => {
    process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const user = await prisma.user.create({ data: { email: `${prefix}@example.test`, name: "CI payout recipient" }, select: { id: true } }); userId = user.id;
    const venue = await prisma.venue.create({ data: { name: "CI payout venue", slug: prefix }, select: { id: true } }); venueId = venue.id;
    const table = await prisma.tableSession.create({ data: { venueId }, select: { id: true } }); tableId = table.id;
    const actor = await prisma.referralActor.create({ data: { userId, actorType: "TOUR_GUIDE", displayName: "CI payout recipient" }, select: { id: true } });
    const rule = await prisma.commissionRule.create({ data: { scopeType: "REFERRER_ACTOR", scopeId: actor.id, percentageBps: 500 }, select: { id: true } }); ruleId = rule.id;
    const allocation = await prisma.commissionAllocation.create({ data: { tableSessionId: tableId, earnerType: "REFERRER", earnerRefId: actor.id, status: "APPROVED", amountCents: 4500, ruleVersionId: ruleId, commissionRuleSnapshot: { ruleId, version: 1 } }, select: { id: true } }); allocationId = allocation.id;
    await upsertOwnProfile(userId, { bankName: "CI Bank", bankCountry: "PA", accountHolderName: "CI payout recipient", accountType: "CHECKING", currency: "USD", banescoAccountNumber: "000012345678", payoutAuthorization: true });
  });
  afterAll(async () => {
    if (instructionId) { await prisma.payoutInstructionEvent.deleteMany({ where: { instructionId } }); await prisma.payoutInstruction.delete({ where: { id: instructionId }, select: { id: true } }); }
    if (allocationId) await prisma.commissionAllocation.delete({ where: { id: allocationId }, select: { id: true } });
    if (ruleId) await prisma.commissionRule.delete({ where: { id: ruleId }, select: { id: true } });
    if (tableId) await prisma.tableSession.delete({ where: { id: tableId }, select: { id: true } });
    if (venueId) await prisma.venue.delete({ where: { id: venueId }, select: { id: true } });
    if (userId) { await prisma.referralActor.deleteMany({ where: { userId } }); await prisma.auditLog.deleteMany({ where: { actorId: userId } }); await prisma.user.delete({ where: { id: userId }, select: { id: true } }); }
    if (previousKey === undefined) delete process.env.APP_ENCRYPTION_KEY; else process.env.APP_ENCRYPTION_KEY = previousKey;
  });
  it("blocks incomplete bank readiness; settles exact approved earnings with two reviewers and immutable evidence", async () => {
    expect((await payoutRoster()).find(r => r.userId === userId)?.status).toBe("MISSING_INFO");
    await expect(prepareAllocationPayment(allocationId, userId)).rejects.toThrow(/verify/);
    await prisma.beneficiaryProfile.update({ where: { userId }, data: { bankReadinessStatus: "BANK_READY", proofOfAddressStatus: "NOT_REQUIRED", identificationStatus: "NOT_REQUIRED", taxOrRucStatus: "NOT_REQUIRED" } });
    instructionId = await prepareAllocationPayment(allocationId, userId);
    expect(await prepareAllocationPayment(allocationId, userId)).toBe(instructionId);
    expect(await prisma.influencerProfile.findUnique({ where: { userId }, select: { id: true } })).toBeNull();
    await expect(paymentAction(instructionId, userId, "approve", "", "")).rejects.toThrow(/different/);
    await paymentAction(instructionId, `${prefix}-checker`, "approve", "", "");
    const details = await paymentAction(instructionId, userId, "reveal", "", "");
    expect(details).toHaveProperty("accountNumber", "000012345678");
    await paymentAction(instructionId, userId, "submit", prefix, "CI bank submission receipt");
    await expect(paymentAction(instructionId, userId, "settle", prefix, "CI bank statement record", 4500, "2026-01-01")).rejects.toThrow(/different/);
    await expect(paymentAction(instructionId, `${prefix}-checker`, "settle", prefix, "CI bank statement record", 4400, "2026-01-01")).rejects.toThrow(/exactly/);
    await paymentAction(instructionId, `${prefix}-checker`, "settle", prefix, "CI bank statement record", 4500, "2026-01-01");
    expect((await prisma.commissionAllocation.findUnique({ where: { id: allocationId }, select: { status: true } }))?.status).toBe("PAID");
    const rows = await listPayments(userId);
    expect(rows[0].status).toBe("SETTLED");
    expect(rows[0].events.map(e => e.action)).toEqual(["PREPARED", "APPROVED", "COORDINATES_VIEWED", "SUBMITTED", "SETTLED"]);
    expect(JSON.stringify(rows)).not.toContain("000012345678");
    await expect(paymentAction(instructionId, `${prefix}-checker`, "settle", prefix, "CI duplicate attempt", 4500, "2026-01-01")).rejects.toThrow(/state/);
  });
});
