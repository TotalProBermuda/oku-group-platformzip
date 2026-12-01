import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ state: {} as Record<string, unknown>, items: [] as unknown[], links: [] as unknown[], materialize: vi.fn(), write: vi.fn(), raw: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mock.transaction } }));
vi.mock("@/server/series/sessionState", () => ({ loadSessionState: vi.fn(async () => mock.state) }));
vi.mock("@/server/series/sessionManagement", () => ({
  buildManagementPlan: vi.fn(() => ({ blocked: [], warnings: [], nextState: mock.state, nextSessions: new Map() })),
  materializeSession: mock.materialize,
}));
import { previewWdwRelease, applyWdwRelease } from "@/server/series/wdw2027Release";

beforeEach(() => {
  vi.clearAllMocks();
  mock.items = []; mock.links = [];
  mock.state = {
    series: { slug: "wine-down-wednesday", status: "PUBLISHED", ticketTypes: [{ id: "ga", ticketStatus: "ACTIVE", visibilityMode: "VISIBLE", requiresMembership: false, earlyAccessOnly: false, priceCents: 4500 }] },
    sessions: [{ id: "cmvaxlw5o000221rdoe2uixur", title: "Discover Bordeaux", startsAt: new Date("2026-11-04T23:00:00Z"), endsAt: new Date("2026-11-05T02:00:00Z"), soldCount: 0, tickets: [], Order: [], ticketPrices: [] }],
  };
  mock.transaction.mockImplementation(async operation => operation({ $queryRaw: mock.raw,
    menuItemRecord: { findMany: async () => mock.items }, sessionMenuLink: { findMany: async () => mock.links, upsert: mock.write },
    session: { update: mock.write }, auditLog: { create: mock.write }, venueMenuRecord: { create: mock.write },
  }));
});
describe("programme release preflight", () => {
  it("refuses to reschedule W01", async () => {
    await expect(previewWdwRelease("W01")).rejects.toThrow("historical");
    expect(mock.materialize).not.toHaveBeenCalled();
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("refuses ticket history instead of silently moving customer admission", async () => {
    (mock.state.sessions as Array<Record<string, unknown>>)[0].tickets = [{ id: "existing-ticket" }];
    await expect(previewWdwRelease("W02")).rejects.toThrow("ticket/order history");
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("does not publish with an unexpected session-specific price", async () => {
    (mock.state.sessions as Array<Record<string, unknown>>)[0].ticketPrices = [{ ticketTypeId: "ga", priceCents: 6000 }];
    await expect(previewWdwRelease("W02")).rejects.toThrow("$45");
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("stops on duplicate canonical wine identities", async () => {
    mock.items = [1, 2].map(id => ({ id, name: { en: "Cuvée Prestige 2021" }, producerName: "Château de Callac" }));
    await expect(previewWdwRelease("W02")).rejects.toThrow("Duplicate wine records");
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("does not duplicate a wine already owned by a house menu", async () => {
    mock.items = [{ id: "existing", name: "Cuvée Prestige 2021", producerName: "Château de Callac", section: { menu: { isHouseMenu: true } } }];
    await expect(previewWdwRelease("W02")).rejects.toThrow("will not duplicate or move");
  });
  it("requires a fresh baseline before any mutation", async () => {
    await expect(applyWdwRelease("W02", "outdated", "admin")).rejects.toThrow("Records changed after preview");
    expect(mock.materialize).not.toHaveBeenCalled();
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("previews the exact existing ID, four wines and Panama schedule without writes", async () => {
    const preview = await previewWdwRelease("W02");
    expect(preview.sessionId).toBe("cmvaxlw5o000221rdoe2uixur");
    expect(preview.after.startsAt).toBe("2027-01-06T23:00:00Z");
    expect(preview.after.salesThroughEventEnd).toBe(true);
    expect(preview.after.wines.map(wine => wine.name)).toEqual(["Cuvée Prestige 2021", "Château Maltus", "G de Château Guiraud — Bordeaux Blanc", "Gosset Grande Réserve Brut Champagne"]);
    expect(mock.write).not.toHaveBeenCalled();
  });
});
