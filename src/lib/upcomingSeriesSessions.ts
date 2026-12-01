/** Public series discovery is chronological and never promotes historical occurrences. */
export function upcomingSeriesSessions<T extends { startsAt: string; endsAt: string; status?: string; allowLateSales?: boolean }>(sessions: readonly T[], now = Date.now()): T[] {
  return sessions.filter(session => {
    const start = Date.parse(session.startsAt), end = Date.parse(session.endsAt);
    return Number.isFinite(start) && Number.isFinite(end) && end > now &&
      (!session.status || ["SCHEDULED", "SOLD_OUT"].includes(session.status)) &&
      (start > now || session.allowLateSales === true);
  }).sort((a,b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
