import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LocaleContext } from "@/components/i18n/LocaleProvider";
import BeneficiaryAccountContent from "@/components/account/BeneficiaryAccountContent";
import { translations } from "@/i18n/translationsData";
import type { Locale } from "@/types/i18n";

describe("complete payout account localization", () => {
  for (const locale of ["en", "es", "pt"] as Locale[]) it(`renders the full bank/document/push flow in ${locale}`, () => {
    const copy = translations[locale].payouts;
    const html = renderToStaticMarkup(<LocaleContext.Provider value={{locale, t: () => ""}}><BeneficiaryAccountContent profile={null} documents={[]} /></LocaleContext.Provider>);
    for (const key of ["title", "accountNumber", "confirmAccount", "country", "holder", "checking", "savings", "consent", "documents", "doc.PROOF_OF_ADDRESS", "noFile", "save", "pushTitle", "pushPrivacy", "status.MISSING_INFO", "blocked", "notEligible"] as const) {
      const expected = renderToStaticMarkup(<>{copy[key]}</>);
      expect(html).toContain(expected);
    }
    expect(html).not.toContain("MISSING_INFO");
    if (locale !== "en") {
      expect(html).not.toContain("Your payout account");
      expect(html).not.toContain("No file uploaded.");
      expect(html).not.toContain("Save bank info");
    }
  });
});
