import { describe, expect, it } from "vitest";
import { WDW_PROGRAMME, WDW_WINES, WDW_LOCALES, wdwDescription } from "@/data/wdw2027";
import { sessionPlacementArtworkCandidates, checkoutArtworkCandidates } from "@/lib/eventArtwork";

describe("approved Wine Down 2027 programme", () => {
  it("preserves the seven existing IDs, excludes W01, and schedules Wednesdays at 6pm Panama", () => {
    expect(WDW_PROGRAMME.map(event => event.date)).toEqual(["2027-01-06", "2027-01-13", "2027-01-20", "2027-01-27", "2027-02-03", "2027-02-10", "2027-02-17"]);
    expect(new Set(WDW_PROGRAMME.map(event => event.id)).size).toBe(7);
    expect(WDW_PROGRAMME[0].id).toBe("cmvaxlw5o000221rdoe2uixur");
    expect(WDW_PROGRAMME.some(event => event.week === "W01" || event.id === "cmv1ohwb40006w3f2woikjbnk")).toBe(false);
    for (const event of WDW_PROGRAMME) {
      const start = new Date(`${event.date}T23:00:00Z`);
      expect(start.getUTCDay()).toBe(3);
      expect(new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: "America/Panama" }).format(start)).toBe("18");
      for (const locale of WDW_LOCALES) {
        const copy = wdwDescription(event, locale);
        expect(copy).toContain("2027");
        expect(copy).toContain("45");
        expect(copy).toContain("Flor de Caña");
        expect(copy).toContain("OKÜ – CATCH");
        expect(copy).not.toMatch(/2026|November|December/);
      }
    }
  });
  it("uses canonical wine keys across weeks and preserves explicit vintages", () => {
    expect(WDW_PROGRAMME[0].wines).toEqual(["callacPrestige", "maltus", "guiraud", "gossetReserve"]);
    expect(WDW_PROGRAMME.map(event => event.wines.length)).toEqual([4, 4, 4, 3, 4, 4, 4]);
    expect(WDW_WINES.callacPrestige[0]).toBe("Cuvée Prestige 2021");
    expect(WDW_WINES.grandeLande[0]).toBe("Grande Lande 2022");
    expect(new Set(WDW_PROGRAMME.flatMap(event => event.wines)).size).toBe(19);
  });
});
describe("localized placement artwork", () => {
  const session = { fieldModes: { "artworkPlacement.ticket.es": { mode: "override", value: "/campaigns/wdw-2027/W02/es/ticket.webp" } }, flyerImageUrlEn: "/en.webp", flyerImageUrlEs: "/es.webp" };
  it("uses the exact locale and placement, including checkout", () => {
    expect(sessionPlacementArtworkCandidates(session, "es", "ticket")[0]).toBe("/campaigns/wdw-2027/W02/es/ticket.webp");
    expect(checkoutArtworkCandidates(session, "es", {})[0]).toBe("/campaigns/wdw-2027/W02/es/ticket.webp");
    expect(sessionPlacementArtworkCandidates(session, "es", "card")[0]).toBe("/es.webp");
    expect(sessionPlacementArtworkCandidates(session, "pt", "ticket")[0]).toBe("/en.webp");
  });
  it("rejects unsafe placement URLs and preserves legacy fallbacks", () => {
    const unsafe = { ...session, fieldModes: { "artworkPlacement.card.es": { mode: "override", value: "javascript:alert(1)" } } };
    expect(sessionPlacementArtworkCandidates(unsafe, "es", "card")[0]).toBe("/es.webp");
    expect(sessionPlacementArtworkCandidates({ flyerImageUrlEs: "/es.webp", flyerImageUrlMobileEs: "/es-mobile.webp" }, "es", "card", undefined, true)[0]).toBe("/es-mobile.webp");
  });
});
