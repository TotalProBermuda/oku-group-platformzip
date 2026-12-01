import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/server/security/encryption";
import { evaluatePayoutReadiness } from "@/server/beneficiaries/beneficiaryService";
import { revalidateBatchIntegrity } from "./payoutBatchService";
import type { Prisma } from "@prisma/client";

async function allocationUser(tx: Prisma.TransactionClient, refId: string) {
  const [actor, host, influencer, legacy] = await Promise.all([
    tx.referralActor.findUnique({ where: { id: refId }, select: { userId: true } }),
    tx.restaurantHostProfile.findUnique({ where: { id: refId }, select: { userId: true } }),
    tx.influencerProfile.findUnique({ where: { id: refId }, select: { userId: true } }),
    tx.referrer.findUnique({ where: { id: refId }, select: { userId: true } }),
  ]);
  const ids = [...new Set([actor?.userId, host?.userId, influencer?.userId, legacy?.userId].filter((id): id is string => !!id))];
  if (ids.length !== 1) throw new Error("Earner identity must resolve to exactly one active portal account.");
  const user = await tx.user.findUnique({ where: { id: ids[0] }, select: { status: true } });
  if (user?.status !== "ACTIVE") throw new Error("Earner portal account is not active.");
  return ids[0];
}

export async function listUnbatchedAllocations() {
  return prisma.commissionAllocation.findMany({ where: { status: "APPROVED", payoutInstruction: null, ledgerEntries: { none: {} }, ruleVersionId: { not: null } }, select: { id: true, earnerType: true, earnerRefId: true, amountCents: true, currency: true, ruleVersionId: true, sourceCheckId: true, tableSessionId: true, adjustments: { select: { deltaCents: true } } }, take: 500, orderBy: { createdAt: "asc" } });
}

export async function prepareAllocationPayment(allocationId: string, actorId: string) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "CommissionAllocation" WHERE id = ${allocationId} FOR UPDATE`;
    const a = await tx.commissionAllocation.findUnique({ where: { id: allocationId }, include: { adjustments: true, ledgerEntries: true, payoutInstruction: true } });
    if (a?.payoutInstruction) return a.payoutInstruction.id;
    if (!a || a.status !== "APPROVED" || a.currency !== "USD" || a.ledgerEntries.length || !a.ruleVersionId) throw new Error("Select an approved USD allocation with an explicit earning rule and no existing ledger/payment claim.");
    const userId = await allocationUser(tx, a.earnerRefId);
    const b = await tx.beneficiaryProfile.findUnique({ where: { userId } });
    if (!b || !evaluatePayoutReadiness(b).ready || !b.banescoAccountNumberEncrypted || !b.bankCountry || !b.bankName || !b.accountHolderName || !b.accountType || b.currency !== a.currency) throw new Error("Complete and verify the recipient's bank destination before preparing payment.");
    const amountCents = a.amountCents + a.adjustments.reduce((sum, adj) => sum + adj.deltaCents, 0);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error("Allocation net amount must be positive.");
    const p = await tx.payoutInstruction.create({ data: { sourceAllocationId: a.id, sourceSnapshot: { ruleVersionId: a.ruleVersionId, commissionRuleSnapshot: a.commissionRuleSnapshot, tableSessionId: a.tableSessionId, sourceCheckId: a.sourceCheckId, adjustmentIds: a.adjustments.map(x => x.id), amountCents }, beneficiaryUserId: userId, amountCents, currency: a.currency, status: "AWAITING_APPROVAL", destinationEncrypted: encryptSecret(JSON.stringify({ accountNumber: decryptSecret(b.banescoAccountNumberEncrypted), accountType: b.accountType, swiftBic: b.swiftBic })), destinationLast4: b.banescoAccountLast4 ?? "", bankName: b.bankName, bankCountry: b.bankCountry, accountHolderName: b.accountHolderName, beneficiaryVersion: b.updatedAt, ledgerEntryIds: [], createdById: actorId, events: { create: { actorId, action: "PREPARED" } } } });
    await tx.commissionAllocation.update({ where: { id: a.id }, data: { status: "PROCESSING" } });
    await tx.auditLog.create({ data: { actorId, action: "payout.payment.prepared", metadata: { instructionId: p.id, allocationId: a.id, amountCents } } });
    return p.id;
  }, { isolationLevel: "Serializable" });
}

export function assertPaymentTransition(status: string, action: string, actor: string, submitter: string | null) {
  const allowed: Record<string, string[]> = { reprepare: ["READY", "FAILED"], approve: ["AWAITING_APPROVAL"], submit: ["READY"], settle: ["SUBMITTED"], fail: ["SUBMITTED"] };
  if (!allowed[action]?.includes(status)) throw new Error("Payment state changed or action is not available. Refresh before continuing.");
  if (action === "settle" && actor === submitter) throw new Error("A different Finance reviewer must confirm settlement.");
}

export function assertSettlementEvidence(expected: number, matched: number | undefined, valueDate: string | undefined) {
  if (!Number.isSafeInteger(matched) || matched !== expected) throw new Error("Bank statement amount must exactly match this payment.");
  const date = valueDate ? new Date(valueDate) : new Date(NaN);
  if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now()) throw new Error("Enter the bank's actual settlement value date (not a future date).");
  return date;
}

export async function preparePayments(batchId: string, actorId: string) {
  return prisma.$transaction(async tx => {
    // Serialize preparation with other batch actions, including repeated clicks.
    await tx.$queryRaw`SELECT id FROM "PayoutBatch" WHERE id = ${batchId} FOR UPDATE`;
    const batch = await tx.payoutBatch.findUnique({ where: { id: batchId }, include: { entries: { include: { influencer: true } }, payments: true, subCommissions: true } });
    if (!batch || batch.status !== "APPROVED") throw new Error("Only an approved, unexported batch can prepare payments. Exported legacy batches require separate reconciliation.");
    if (batch.currency !== "USD") throw new Error("Only USD payout instructions are supported.");
    if (batch.payments.length) return batch.payments.length;
    if (batch.subCommissions.length) throw new Error("Separate sub-commissions from this batch; they are not included in the approved transfer total.");
    const integrity = await revalidateBatchIntegrity(batchId, tx);
    if (!integrity.ok) throw new Error("Batch integrity check failed. Review the batch before payment.");
    const recipients = new Map<string, typeof batch.entries>();
    for (const entry of batch.entries) recipients.set(entry.influencerId, [...(recipients.get(entry.influencerId) ?? []), entry]);
    const safeTotal = batch.entries.reduce((sum, e) => sum + (e.type === "COMMISSION_EARNED" ? e.amountCents : -Math.abs(e.amountCents)), 0);
    if (safeTotal !== batch.totalCents) throw new Error("Reversal sign/total mismatch. Review this batch before preparing bank instructions.");
    for (const [influencerId, entries] of recipients) {
      const userId = entries[0].influencer.userId;
      if (!userId) throw new Error("Recipient has no linked portal account.");
      if ((await tx.user.findUnique({ where: { id: userId }, select: { status: true } }))?.status !== "ACTIVE") throw new Error("Recipient portal account is not active.");
      const beneficiary = await tx.beneficiaryProfile.findUnique({ where: { userId } });
      if (!beneficiary || !evaluatePayoutReadiness(beneficiary).ready || !beneficiary.banescoAccountNumberEncrypted || !beneficiary.bankCountry || !beneficiary.bankName || !beneficiary.accountHolderName || !beneficiary.accountType) throw new Error("Recipient bank details require Finance approval, receiving country, and bank readiness.");
      const amountCents = entries.reduce((sum, e) => sum + (e.type === "COMMISSION_EARNED" ? e.amountCents : -Math.abs(e.amountCents)), 0);
      if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || beneficiary.currency !== batch.currency) throw new Error("Recipient total must be positive and match the destination currency.");
      const payment = await tx.payoutInstruction.create({ data: {
        batchId, influencerId, beneficiaryUserId: userId, amountCents, currency: batch.currency,
        destinationEncrypted: encryptSecret(JSON.stringify({ accountNumber: decryptSecret(beneficiary.banescoAccountNumberEncrypted), accountType: beneficiary.accountType, swiftBic: beneficiary.swiftBic })),
        destinationLast4: beneficiary.banescoAccountLast4 ?? "", bankName: beneficiary.bankName,
        bankCountry: beneficiary.bankCountry, accountHolderName: beneficiary.accountHolderName,
        beneficiaryVersion: beneficiary.updatedAt, ledgerEntryIds: entries.map(e => e.id), createdById: actorId,
        events: { create: { actorId, action: "PREPARED" } },
      } });
      await tx.auditLog.create({ data: { actorId, action: "payout.payment.prepared", metadata: { instructionId: payment.id, batchId, amountCents, currency: batch.currency } } });
    }
    return recipients.size;
  }, { isolationLevel: "Serializable" });
}

// Explicit projection: encrypted coordinates never reach list/portal responses.
const paymentSelect = {
  id: true, batchId: true, beneficiaryUserId: true, amountCents: true, currency: true,
  status: true, destinationLast4: true, bankName: true, bankCountry: true,
  sourceAllocationId: true, sourceSnapshot: true, approvedById: true,
  accountHolderName: true, ledgerEntryIds: true, submittedAt: true, settledAt: true,
  createdAt: true, events: { select: { id: true, actorId: true, action: true, bankReference: true, evidence: true, matchedAmountCents: true, valueDate: true, occurredAt: true }, orderBy: { occurredAt: "asc" as const } },
} as const;

export async function listPayments(userId?: string) {
  return prisma.payoutInstruction.findMany({ where: userId ? { beneficiaryUserId: userId } : {}, select: paymentSelect, orderBy: { createdAt: "desc" }, take: 500 });
}

export async function paymentAction(id: string, actorId: string, action: "reprepare" | "approve" | "submit" | "settle" | "fail" | "reveal", bankReference: string, evidence: string, matchedAmountCents?: number, valueDate?: string) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "PayoutInstruction" WHERE id = ${id} FOR UPDATE`;
    const p = await tx.payoutInstruction.findUnique({ where: { id }, include: { batch: true } });
    if (!p) throw new Error("Payment not found.");
    if (["reprepare", "approve", "submit", "reveal"].includes(action) && (await tx.user.findUnique({ where: { id: p.beneficiaryUserId }, select: { status: true } }))?.status !== "ACTIVE") throw new Error("Recipient portal account is not active.");
    if (action === "reprepare") {
      assertPaymentTransition(p.status, action, actorId, p.submittedById);
      if (evidence.trim().length < 10) throw new Error("Document why replacement/retry is safe, including confirmation that no previous attempt remains pending.");
      if (p.status === "FAILED" && actorId === p.submittedById) throw new Error("A different Finance reviewer must authorize retry after confirmed bank failure.");
      const b = await tx.beneficiaryProfile.findUnique({ where: { userId: p.beneficiaryUserId } });
      if (!b || !evaluatePayoutReadiness(b).ready || !b.banescoAccountNumberEncrypted || !b.bankName || !b.bankCountry || !b.accountHolderName || b.currency !== p.currency) throw new Error("The new destination must first be bank-ready and currency-compatible.");
      await tx.payoutInstructionEvent.create({ data: { instructionId: id, actorId, action: "REPREPARED", evidence: evidence.trim(), previousDestinationEncrypted: encryptSecret(JSON.stringify({ encryptedCoordinates: p.destinationEncrypted, bankName: p.bankName, bankCountry: p.bankCountry, accountHolderName: p.accountHolderName, last4: p.destinationLast4, beneficiaryVersion: p.beneficiaryVersion.toISOString() })) } });
      await tx.payoutInstruction.update({ where: { id }, data: { status: "AWAITING_APPROVAL", createdById: actorId, approvedById: null, approvedAt: null, submittedAt: null, submittedById: null, beneficiaryVersion: b.updatedAt, destinationEncrypted: encryptSecret(JSON.stringify({ accountNumber: decryptSecret(b.banescoAccountNumberEncrypted), accountType: b.accountType, swiftBic: b.swiftBic })), destinationLast4: b.banescoAccountLast4 ?? "", bankName: b.bankName, bankCountry: b.bankCountry, accountHolderName: b.accountHolderName } });
      await tx.auditLog.create({ data: { actorId, action: "payout.payment.reprepare", metadata: { instructionId: id, before: p.status, after: "AWAITING_APPROVAL" } } });
      return { recorded: true };
    }
    if (action === "reveal") {
      if (p.status !== "READY") throw new Error("Bank coordinates are available only for a ready payment.");
    } else {
      assertPaymentTransition(p.status, action, actorId, p.submittedById);
      if (action === "approve" && actorId === p.createdById) throw new Error("A different Finance reviewer must approve this payment.");
      if (action !== "approve" && (bankReference.trim().length < 3 || evidence.trim().length < 10)) throw new Error("Provide the bank reference and a meaningful evidence/receipt reference. Do not paste bank account numbers.");
      if (action === "settle") {
        assertSettlementEvidence(p.amountCents, matchedAmountCents, valueDate);
        const submission = await tx.payoutInstructionEvent.findFirst({ where: { instructionId: id, action: "SUBMITTED" }, orderBy: { occurredAt: "desc" } });
        if (!submission || submission.bankReference !== bankReference.trim()) throw new Error("Settlement must match the recorded submission's bank reference.");
        // Serialize duplicate-reference checks across recipients.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${bankReference.trim()}))::text`;
        const duplicate = await tx.payoutInstructionEvent.findFirst({ where: { action: "SETTLED", bankReference: bankReference.trim(), instructionId: { not: id } } });
        if (duplicate) throw new Error("This bank settlement reference is already recorded for another payment.");
      }
    }
    if (action === "approve" || action === "submit" || action === "reveal") {
      const b = await tx.beneficiaryProfile.findUnique({ where: { userId: p.beneficiaryUserId } });
      if (!b || !evaluatePayoutReadiness(b).ready || b.updatedAt.getTime() !== p.beneficiaryVersion.getTime()) throw new Error("Bank details/readiness changed. Do not transfer; Finance must review the prepared instruction.");
      if (p.batchId && !p.sourceAllocationId) {
        const integrity = await revalidateBatchIntegrity(p.batchId, tx);
        if (!integrity.ok || p.batch?.status !== "APPROVED") throw new Error("Batch approval or ledger integrity changed. Payment is blocked.");
      } else if (p.sourceAllocationId) {
        const a = await tx.commissionAllocation.findUnique({ where: { id: p.sourceAllocationId }, include: { adjustments: true } });
        if (!a || a.status !== "PROCESSING" || a.amountCents + a.adjustments.reduce((s, x) => s + x.deltaCents, 0) !== p.amountCents || await allocationUser(tx, a.earnerRefId) !== p.beneficiaryUserId) throw new Error("Source allocation changed; payment is blocked for review.");
      } else throw new Error("Payment source is missing.");
    }
    await tx.payoutInstructionEvent.create({ data: { instructionId: id, actorId, action: action === "reveal" ? "COORDINATES_VIEWED" : action === "approve" ? "APPROVED" : action === "submit" ? "SUBMITTED" : action === "settle" ? "SETTLED" : "FAILED", bankReference: ["reveal", "approve"].includes(action) ? null : bankReference.trim(), evidence: ["reveal", "approve"].includes(action) ? null : evidence.trim(), matchedAmountCents: action === "settle" ? matchedAmountCents : null, valueDate: action === "settle" ? new Date(valueDate!) : null } });
    await tx.auditLog.create({ data: { actorId, action: `payout.payment.${action}`, metadata: { instructionId: id, batchId: p.batchId, before: p.status } } });
    if (action === "reveal") return JSON.parse(decryptSecret(p.destinationEncrypted)) as { accountNumber: string; accountType: string; swiftBic: string | null };
    await tx.payoutInstruction.update({ where: { id }, data: action === "approve" ? { status: "READY", approvedById: actorId, approvedAt: new Date() } : action === "submit" ? { status: "SUBMITTED", submittedById: actorId, submittedAt: new Date() } : action === "settle" ? { status: "SETTLED", settledById: actorId, settledAt: new Date() } : { status: "FAILED" } });
    if (action === "settle" && p.sourceAllocationId) {
      const changed = await tx.commissionAllocation.updateMany({ where: { id: p.sourceAllocationId, status: "PROCESSING" }, data: { status: "PAID" } });
      if (!changed.count) await tx.auditLog.create({ data: { actorId, action: "payout.payment.source_changed_after_submission", metadata: { instructionId: id, allocationId: p.sourceAllocationId, reviewRequired: true } } });
    }
    if (action === "settle" && p.batchId && p.influencerId) {
      await tx.ledgerEntry.create({ data: { id: `payout-settlement:${p.id}`, influencerId: p.influencerId, type: "COMMISSION_PAID", amountCents: p.amountCents, currency: p.currency, note: `Bank-settled payout instruction ${p.id}; approved batch ${p.batchId}` } });
    }
    return { recorded: true };
  }, { isolationLevel: "Serializable" });
}
