// Remind about missing receiving-bank details, not Finance review/holds.
export function needsPayoutSetup(row: { status: string; accountLast4: string | null }) {
  return !row.accountLast4 && ["NOT_STARTED", "MISSING_INFO"].includes(row.status);
}
