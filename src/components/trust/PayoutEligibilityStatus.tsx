"use client";
import { AlertStrip } from "@/components/ui/dashboard/AlertStrip";
import { usePayoutCopy } from "@/i18n/usePayoutCopy";
import { BeneficiaryStatusPill, type BeneficiaryStatusValue } from "./BeneficiaryStatusPill";
import {
  deriveEligibilityDisplay,
  type PayoutReadinessResult,
} from "./payoutReadinessHelpers";

export interface PayoutEligibilityStatusProps {
  /** Single source of truth — must be the value returned by evaluatePayoutReadiness. */
  result: PayoutReadinessResult;
  /** Optional CTA shown only when blocked. */
  whyBlockedHref?: string;
  whyBlockedLabel?: string;
  /** Layout — mobile stacks the pill above the reason. */
  layout?: "stacked" | "inline";
}

export function PayoutEligibilityStatus({
  result,
  whyBlockedHref,
  whyBlockedLabel,
  layout = "inline",
}: PayoutEligibilityStatusProps) {
  const display = deriveEligibilityDisplay(result);
  const { p } = usePayoutCopy();
  const label = p(result.ready ? "eligible" : result.status === "ON_HOLD" ? "onHold" : "blocked");
  const reason = display.primaryReason;
  const primaryReason = !reason ? null : reason === "Not yet eligible" ? p("notEligible") : reason === "Beneficiary profile missing" ? p("missingProfile") : reason === "Beneficiary rejected by OKÜ" ? p("rejectedProfile") : reason.startsWith("Bank readiness incomplete (") ? p("readinessIncomplete", {status: p(`status.${result.status as BeneficiaryStatusValue}`)}) : reason === "Compliance hold" ? p("complianceHold") : reason.startsWith("Compliance hold: ") ? p("holdReason", {reason: reason.slice(17)}) : reason;
  const pillStatus = (result.status as BeneficiaryStatusValue) || "MISSING_INFO";

  const direction = layout === "stacked" ? "column" : "row";

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ display: "flex", flexDirection: "column", gap: 8 }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: direction,
          alignItems: layout === "inline" ? "center" : "flex-start",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <BeneficiaryStatusPill status={pillStatus} />
        <span style={{ fontSize: 14, color: "#1a1614", fontWeight: 600 }}>
          {label}
        </span>
        {primaryReason && (
          <span style={{ fontSize: 13, color: "#6b7280" }}>
            — {primaryReason}
          </span>
        )}
      </div>
      {!result.ready && display.tone !== "green" && whyBlockedHref && (
        <AlertStrip variant={display.tone === "red" ? "error" : "warning"}>
          <a
            href={whyBlockedHref}
            style={{ color: "inherit", fontWeight: 600, textDecoration: "underline" }}
          >
            {whyBlockedLabel ?? p("whyBlocked")}
          </a>
        </AlertStrip>
      )}
    </div>
  );
}

export default PayoutEligibilityStatus;
