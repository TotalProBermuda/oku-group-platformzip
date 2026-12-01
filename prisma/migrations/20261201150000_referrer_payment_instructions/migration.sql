-- AlterTable
ALTER TABLE "BeneficiaryProfile" ADD COLUMN     "bankCountry" VARCHAR(2);

-- CreateTable
CREATE TABLE "PayoutInstruction" (
    "id" TEXT NOT NULL,
    "batchId" TEXT,
    "influencerId" TEXT,
    "sourceAllocationId" TEXT,
    "sourceSnapshot" JSONB,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "beneficiaryUserId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'READY',
    "destinationEncrypted" TEXT NOT NULL,
    "destinationLast4" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "bankCountry" TEXT,
    "accountHolderName" TEXT NOT NULL,
    "beneficiaryVersion" TIMESTAMP(3) NOT NULL,
    "ledgerEntryIds" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "settledById" TEXT,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayoutInstruction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayoutInstructionEvent" (
    "id" TEXT NOT NULL,
    "instructionId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "bankReference" TEXT,
    "evidence" TEXT,
    "matchedAmountCents" INTEGER,
    "valueDate" TIMESTAMP(3),
    "previousDestinationEncrypted" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayoutInstructionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PayoutInstruction_sourceAllocationId_key" ON "PayoutInstruction"("sourceAllocationId");

-- CreateIndex
CREATE INDEX "PayoutInstruction_beneficiaryUserId_createdAt_idx" ON "PayoutInstruction"("beneficiaryUserId", "createdAt");

-- CreateIndex
CREATE INDEX "PayoutInstruction_status_idx" ON "PayoutInstruction"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PayoutInstruction_batchId_influencerId_key" ON "PayoutInstruction"("batchId", "influencerId");

-- CreateIndex
CREATE INDEX "PayoutInstructionEvent_instructionId_occurredAt_idx" ON "PayoutInstructionEvent"("instructionId", "occurredAt");

-- AddForeignKey
ALTER TABLE "PayoutInstruction" ADD CONSTRAINT "PayoutInstruction_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "PayoutBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutInstruction" ADD CONSTRAINT "PayoutInstruction_sourceAllocationId_fkey" FOREIGN KEY ("sourceAllocationId") REFERENCES "CommissionAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutInstructionEvent" ADD CONSTRAINT "PayoutInstructionEvent_instructionId_fkey" FOREIGN KEY ("instructionId") REFERENCES "PayoutInstruction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Financial invariants enforced independently of application callers.
ALTER TABLE "PayoutInstruction" ADD CONSTRAINT "PayoutInstruction_positive_usd" CHECK ("amountCents" > 0 AND "currency" = 'USD');
-- A direct allocation can later join a bank-submission batch without losing
-- its original source. At least one authoritative source must remain linked.
ALTER TABLE "PayoutInstruction" ADD CONSTRAINT "PayoutInstruction_has_source" CHECK ("batchId" IS NOT NULL OR "sourceAllocationId" IS NOT NULL);
ALTER TABLE "PayoutInstruction" ADD CONSTRAINT "PayoutInstruction_valid_status" CHECK ("status" IN ('AWAITING_APPROVAL', 'READY', 'SUBMITTED', 'SETTLED', 'FAILED'));
ALTER TABLE "PayoutInstructionEvent" ADD CONSTRAINT "PayoutInstructionEvent_settlement_evidence" CHECK ("action" <> 'SETTLED' OR ("bankReference" IS NOT NULL AND "evidence" IS NOT NULL AND "matchedAmountCents" IS NOT NULL AND "matchedAmountCents" > 0 AND "valueDate" IS NOT NULL));

