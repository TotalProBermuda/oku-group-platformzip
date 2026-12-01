import { beforeEach, describe, expect, it, vi } from "vitest";
const { tx, integrity, ready } = vi.hoisted(() => ({
  tx: { $queryRaw: vi.fn(), user: { findUnique: vi.fn() }, ledgerEntry: { create: vi.fn() }, payoutInstruction: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), create: vi.fn() }, payoutInstructionEvent: { create: vi.fn(), findFirst: vi.fn() }, auditLog: { create: vi.fn() }, beneficiaryProfile: { findUnique: vi.fn() }, commissionAllocation: { findUnique: vi.fn(), update: vi.fn() }, payoutBatch: { findUnique: vi.fn() } },
  integrity: vi.fn(), ready: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { ...tx, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } }));
vi.mock("@/server/security/encryption", () => ({ encryptSecret: (s: string) => `encrypted:${s}`, decryptSecret: (s: string) => s.replace(/^encrypted:/, "") }));
vi.mock("@/server/beneficiaries/beneficiaryService", () => ({ evaluatePayoutReadiness: ready }));
vi.mock("@/server/payouts/payoutBatchService", () => ({ revalidateBatchIntegrity: integrity }));
import { assertPaymentTransition, assertSettlementEvidence, listPayments, paymentAction, preparePayments } from "@/server/payouts/paymentInstructions";
const version = new Date("2026-01-01");
const payment = () => ({ id: "pay", status: "READY", batchId: "batch", batch: { status: "APPROVED" }, beneficiaryUserId: "user", beneficiaryVersion: version, amountCents: 4500, submittedById: "maker", createdById: "maker", destinationEncrypted: 'encrypted:{"accountNumber":"0012345"}' });
beforeEach(() => { vi.clearAllMocks(); tx.user.findUnique.mockResolvedValue({ status: "ACTIVE" }); tx.payoutInstruction.findUnique.mockResolvedValue(payment()); tx.beneficiaryProfile.findUnique.mockResolvedValue({ updatedAt: version }); ready.mockReturnValue({ ready: true }); integrity.mockResolvedValue({ ok: true }); tx.payoutInstructionEvent.findFirst.mockResolvedValue(null); });
describe("payment controls", () => {
  it("blocks transfer details for a suspended recipient", async () => {
    tx.user.findUnique.mockResolvedValue({ status: "SUSPENDED" });
    await expect(paymentAction("pay", "maker", "reveal", "", "")).rejects.toThrow(/not active/);
  });
  it("does not permit settlement directly from ready or exported", () => {
    expect(() => assertPaymentTransition("READY", "settle", "checker", "maker")).toThrow();
    expect(() => assertPaymentTransition("EXPORTED", "settle", "checker", "maker")).toThrow();
  });
  it("requires independent settlement reviewer", () => expect(() => assertPaymentTransition("SUBMITTED", "settle", "maker", "maker")).toThrow(/different/));
  it("rejects mismatched amounts and future value dates", () => {
    expect(() => assertSettlementEvidence(4500, 4499, "2025-01-01")).toThrow(/exactly/);
    expect(() => assertSettlementEvidence(4500, 4500, "2999-01-01")).toThrow(/future/);
    expect(assertSettlementEvidence(4500, 4500, "2025-01-01").toISOString()).toContain("2025-01-01");
  });
  it("blocks disclosure and submission when bank details have changed", async () => {
    tx.beneficiaryProfile.findUnique.mockResolvedValue({ updatedAt: new Date("2026-02-01") });
    await expect(paymentAction("pay", "maker", "reveal", "", "")).rejects.toThrow(/changed/);
    await expect(paymentAction("pay", "maker", "submit", "REF123", "Private receipt 123")).rejects.toThrow(/changed/);
    expect(tx.payoutInstructionEvent.create).not.toHaveBeenCalled();
  });
  it("audits authorized disclosure without placing coordinates in the audit row", async () => {
    expect(await paymentAction("pay", "maker", "reveal", "", "")).toEqual({ accountNumber: "0012345" });
    expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toContain("0012345");
    expect(tx.payoutInstruction.update).not.toHaveBeenCalled();
  });
  it("requires evidence to record submission", async () => {
    await expect(paymentAction("pay", "maker", "submit", "", "")).rejects.toThrow(/reference/);
    expect(tx.payoutInstruction.update).not.toHaveBeenCalled();
  });
  it("rejects a settlement reference that differs from submission", async () => {
    tx.payoutInstruction.findUnique.mockResolvedValue({ ...payment(), status: "SUBMITTED" });
    tx.payoutInstructionEvent.findFirst.mockResolvedValue({ bankReference: "REF1" });
    await expect(paymentAction("pay", "checker", "settle", "REF2", "Bank statement row 2", 4500, "2025-01-01")).rejects.toThrow(/match/);
  });
  it("records confirmed settlement and audit in the transaction", async () => {
    tx.payoutInstruction.findUnique.mockResolvedValue({ ...payment(), status: "SUBMITTED" });
    tx.payoutInstructionEvent.findFirst.mockResolvedValueOnce({ bankReference: "REF1" }).mockResolvedValueOnce(null);
    await paymentAction("pay", "checker", "settle", "REF1", "Bank statement row 2", 4500, "2025-01-01");
    expect(tx.payoutInstruction.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "SETTLED", settledById: "checker" }) }));
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "payout.payment.settle" }) }));
  });
  it("never re-prepares a submitted or settled payment", async () => {
    tx.payoutInstruction.findUnique.mockResolvedValue({ ...payment(), status: "SUBMITTED" });
    await expect(paymentAction("pay", "checker", "reprepare", "", "Confirmed failure reviewed")).rejects.toThrow(/state/);
  });
  it("filters self-service history by authenticated user and excludes ciphertext", async () => {
    await listPayments("user");
    const query = tx.payoutInstruction.findMany.mock.calls[0][0];
    expect(query.where).toEqual({ beneficiaryUserId: "user" });
    expect(query.select).not.toHaveProperty("destinationEncrypted");
    expect(query.select.events.select).not.toHaveProperty("previousDestinationEncrypted");
  });
  it("does not turn legacy exported batches into new payments", async () => {
    tx.payoutBatch.findUnique.mockResolvedValue({ status: "EXPORTED" });
    await expect(preparePayments("legacy", "maker")).rejects.toThrow(/unexported/);
    expect(tx.payoutInstruction.create).not.toHaveBeenCalled();
  });
});
