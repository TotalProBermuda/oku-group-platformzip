"use client";
import { useTranslation } from "./useTranslation";
import type copy from "./translations/en/payouts.json";
export type PayoutCopyKey = keyof typeof copy;
export function usePayoutCopy() {
  const { t, locale } = useTranslation();
  const p = (key: PayoutCopyKey, vars: Record<string, string | number> = {}) => {
    let text = t("payouts", key);
    for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value));
    return text;
  };
  return { p, locale };
}
