import { expect, it } from "vitest";
import { needsPayoutSetup } from "@/lib/payoutSetupReminder";
it("prompts missing bank details without nagging people already submitted or on hold", () => {
  expect(needsPayoutSetup({ status: "NOT_STARTED", accountLast4: null })).toBe(true);
  expect(needsPayoutSetup({ status: "MISSING_INFO", accountLast4: null })).toBe(true);
  for (const status of ["READY_FOR_REVIEW", "BANK_READY", "ON_HOLD", "REJECTED"]) expect(needsPayoutSetup({ status, accountLast4: null })).toBe(false);
  expect(needsPayoutSetup({ status: "MISSING_INFO", accountLast4: "1234" })).toBe(false);
});
