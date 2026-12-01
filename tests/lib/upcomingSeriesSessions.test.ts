import { describe, expect, it } from "vitest";
import { upcomingSeriesSessions } from "@/lib/upcomingSeriesSessions";
const now = Date.parse("2027-01-06T23:30:00Z");
const row = (id: string, start: string, end: string, extra = {}) => ({ id, startsAt: start, endsAt: end, status: "SCHEDULED", ...extra });
describe("public series occurrences", () => {
  it("excludes past, cancelled, paused, pending-date and invalid occurrences", () => {
    const rows = [row("past","2026-10-28T23:00:00Z","2026-10-29T02:00:00Z"), ...["CANCELLED","COMPLETED","PAUSED","POSTPONED"].map(status=>row(status,"2027-01-13T23:00:00Z","2027-01-14T02:00:00Z",{status})), row("bad","invalid","invalid")];
    expect(upcomingSeriesSessions(rows,now)).toEqual([]);
  });
  it("lists future events chronologically and preserves input order/data", () => {
    const rows = [row("late","2027-02-03T23:00:00Z","2027-02-04T02:00:00Z"),row("next","2027-01-13T23:00:00Z","2027-01-14T02:00:00Z")];
    expect(upcomingSeriesSessions(rows,now).map(row=>row.id)).toEqual(["next","late"]);
    expect(rows[0].id).toBe("late");
  });
  it("keeps an ongoing event only when late sales are enabled, and future sold-out information", () => {
    const rows = [row("closed","2027-01-06T23:00:00Z","2027-01-07T02:00:00Z"),row("open","2027-01-06T23:00:00Z","2027-01-07T02:00:00Z",{allowLateSales:true}),row("full","2027-01-13T23:00:00Z","2027-01-14T02:00:00Z",{status:"SOLD_OUT"})];
    expect(upcomingSeriesSessions(rows,now).map(row=>row.id)).toEqual(["open","full"]);
  });
});
