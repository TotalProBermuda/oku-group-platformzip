-- Additive: existing checkout and commission records remain unchanged.
ALTER TABLE "Order" ADD COLUMN "eventSalesMemberId" TEXT;
CREATE INDEX "Order_eventSalesMemberId_status_idx" ON "Order"("eventSalesMemberId", "status");
CREATE TABLE "EventSalesTeam" (
 "id" TEXT NOT NULL PRIMARY KEY, "entityId" TEXT NOT NULL, "sessionId" TEXT NOT NULL,
 "managerUserId" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true,
 "createdByUserId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "EventSalesTeam_entityId_sessionId_key" ON "EventSalesTeam"("entityId","sessionId");
CREATE INDEX "EventSalesTeam_managerUserId_active_idx" ON "EventSalesTeam"("managerUserId","active");
CREATE TABLE "EventSalesMember" (
 "id" TEXT NOT NULL PRIMARY KEY, "teamId" TEXT NOT NULL, "userId" TEXT NOT NULL,
 "displayName" TEXT NOT NULL, "email" TEXT NOT NULL, "code" TEXT NOT NULL,
 "active" BOOLEAN NOT NULL DEFAULT true, "invitedAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "EventSalesMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "EventSalesTeam"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "EventSalesMember_code_key" ON "EventSalesMember"("code");
CREATE UNIQUE INDEX "EventSalesMember_teamId_userId_key" ON "EventSalesMember"("teamId","userId");
CREATE INDEX "EventSalesMember_userId_active_idx" ON "EventSalesMember"("userId","active");
