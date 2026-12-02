"use client";
import StatusChip from "@/components/ui/StatusChip";
import { usePayoutCopy } from "@/i18n/usePayoutCopy";

export type BeneficiaryStatusValue =
  | "MISSING_INFO"
  | "READY_FOR_REVIEW"
  | "OKU_APPROVED"
  | "AWAITING_BANK_CONFIRMATION"
  | "BANK_READY"
  | "REJECTED"
  | "ON_HOLD";

const MAP: Record<BeneficiaryStatusValue, { variant: string; label: string }> = {
  MISSING_INFO:               { variant: "gray",   label: "Missing info" },
  READY_FOR_REVIEW:           { variant: "yellow", label: "Ready for review" },
  OKU_APPROVED:               { variant: "yellow", label: "OKÜ approved" },
  AWAITING_BANK_CONFIRMATION: { variant: "yellow", label: "Awaiting Banesco" },
  BANK_READY:                 { variant: "green",  label: "Bank-ready" },
  REJECTED:                   { variant: "red",    label: "Rejected" },
  ON_HOLD:                    { variant: "red",    label: "On hold" },
};

export function BeneficiaryStatusPill({
  status,
  size = "sm",
}: {
  status: BeneficiaryStatusValue;
  size?: "xs" | "sm" | "md";
}) {
  const { p } = usePayoutCopy();
  const m = MAP[status] ?? { variant: "gray", label: status };
  return <StatusChip status={m.variant} label={p(`status.${status}`)} size={size} />;
}

export default BeneficiaryStatusPill;
