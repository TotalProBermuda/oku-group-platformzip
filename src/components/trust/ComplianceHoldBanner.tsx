"use client";

import { useEffect, useState } from "react";
import { AlertStrip } from "@/components/ui/dashboard/AlertStrip";
import { BANK_VS_KYC_SENTENCE } from "./constants";
import { usePayoutCopy } from "@/i18n/usePayoutCopy";

export { BANK_VS_KYC_SENTENCE };

export interface ComplianceHoldBannerProps {
  reason: string;
  contactHref?: string;
  contactLabel?: string;
}

export function ComplianceHoldBanner({
  reason,
  contactHref = "mailto:payouts@oku.group",
  contactLabel = "payouts@oku.group",
}: ComplianceHoldBannerProps) {
  const { p } = usePayoutCopy();
  // First render = role="alert"; subsequent renders downgrade to role="status".
  const [hasAnnounced, setHasAnnounced] = useState(false);
  useEffect(() => {
    setHasAnnounced(true);
  }, []);

  return (
    <div role={hasAnnounced ? "status" : "alert"}>
      <AlertStrip variant="error">
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <strong>{p("holdTitle")}</strong>
          <span>{p("reason")}: {reason}</span>
          <span>
            {p("contact")}{" "}
            <a href={contactHref} style={{ color: "inherit", textDecoration: "underline" }}>
              {contactLabel}
            </a>
            .
          </span>
          <span style={{ marginTop: 6, fontSize: 12, opacity: 0.85 }}>
            {p("verification")}
          </span>
        </div>
      </AlertStrip>
    </div>
  );
}

export default ComplianceHoldBanner;
