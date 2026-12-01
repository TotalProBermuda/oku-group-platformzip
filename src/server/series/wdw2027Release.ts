import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { WDW_LOCALES, WDW_PROGRAMME, WDW_SERIES_ID, WDW_WINES, wdwDescription, type WineKey } from "@/data/wdw2027";
import { loadSessionState } from "./sessionState";
import { buildManagementPlan, materializeSession } from "./sessionManagement";
import type { ManagementInput } from "./sessionFields";
import { sessionProductEnabled } from "@/server/commerce/sessionProducts";
import { WDW_WINE_MEDIA, wdwWineImage } from "@/data/wdwWineMedia";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const norm = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const text = (value: Prisma.JsonValue) => typeof value === "string" ? value : value && typeof value === "object" && !Array.isArray(value) ? String(value.en ?? "") : "";
const localized = (value: string) => ({ en: value, es: value, pt: value });
function fail(message: string): never { throw Object.assign(new Error(message), { status: 409 }); }

function programme(week: string) {
  return WDW_PROGRAMME.find(event => event.week === week) ?? fail("Choose W02–W08. W01 is historical and cannot be changed by this release.");
}
function inputFor(week: string): ManagementInput {
  const event = programme(week);
  const patch: ManagementInput["patch"] = { allowLateSales: { mode: "override", value: true } };
  for (const [index, locale] of WDW_LOCALES.entries()) {
    patch[`content.title.${locale}`] = { mode: "override", value: event.titles[index] };
    patch[`content.subtitle.${locale}`] = { mode: "override", value: event.summaries[index] };
    patch[`content.description.${locale}`] = { mode: "override", value: wdwDescription(event, locale) };
    patch[`artwork.${locale}`] = { mode: "override", value: `/campaigns/wdw-2027/${event.week}/${locale}/card.webp` };
    patch[`artworkMobile.${locale}`] = { mode: "override", value: `/campaigns/wdw-2027/${event.week}/${locale}/portrait.webp` };
  }
  return { kind: "sessions", sessionIds: [event.id], patch, schedules: { [event.id]: {
    startsAt: `${event.date}T23:00:00.000Z`, endsAt: new Date(Date.parse(`${event.date}T23:00:00.000Z`) + 3 * 3600000).toISOString(),
  } } };
}
async function baseline(tx: Prisma.TransactionClient, week: string) {
  const event = programme(week);
  const state = await loadSessionState(tx, WDW_SERIES_ID, [event.id]);
  if (state.series.slug !== "wine-down-wednesday" || state.sessions.length !== 1) fail("The expected production series/session was not found. Nothing changed.");
  const current = state.sessions[0];
  // Rescheduling booked occurrences requires the normal attendee-notice workflow.
  if (current.soldCount || current.tickets.length || current.Order.length) fail("This session has ticket/order history. Use the normal postponement workflow before this programme release.");
  if (state.series.status !== "PUBLISHED") fail("The series must already be published.");
  const tickets = state.series.ticketTypes.filter(ticket => ticket.ticketStatus === "ACTIVE" && ticket.visibilityMode === "VISIBLE" && !ticket.requiresMembership && !ticket.earlyAccessOnly && sessionProductEnabled(current, state.series, ticket.id));
  if (!tickets.length || tickets.some(ticket => (current.ticketPrices.find(price => price.ticketTypeId === ticket.id)?.priceCents ?? ticket.priceCents) !== 4500)) fail("Review enabled public ticket products: the approved event price is $45. No prices were changed.");
  const items = await tx.menuItemRecord.findMany({ include: { section: { include: { menu: { include: { sections: { include: { items: true } } } } } } } });
  const wines = event.wines.map(key => {
    const [name, producer] = WDW_WINES[key];
    const matches = items.filter(item => norm(text(item.name)) === norm(name) && norm(item.producerName ?? "") === norm(producer));
    if (matches.length > 1) fail(`Duplicate wine records need review: ${name}. Nothing changed.`);
    const existing = matches[0];
    if (existing && (existing.section.menu.isHouseMenu || existing.section.menu.sections.flatMap(section => section.items).length !== 1))
      fail(`Existing ${name} belongs to a larger menu. A shared-item association is required; this release will not duplicate or move that record.`);
    return { key, name, producer, menuId: existing?.section.menu.id ?? null, itemId: existing?.id ?? null };
  });
  const links = await tx.sessionMenuLink.findMany({ where: { sessionId: event.id }, include: { menu: true }, orderBy: { id: "asc" } });
  if (links.some(link => link.menu.isPublished && link.menu.menuType === "DRINKS" && !wines.some(wine => wine.menuId === link.menuId)))
    fail("An existing drinks menu is linked to this session. Review it before replacing the selection; no associations were removed.");
  const digest = hash({ state, wines, links });
  return { event, state, current, wines, digest };
}
export async function previewWdwRelease(week: string) {
  return prisma.$transaction(async tx => {
    const { event, state, current, wines, digest } = await baseline(tx, week);
    const plan = buildManagementPlan(state, inputFor(week));
    if (plan.blocked.length) fail(plan.blocked.join(" "));
    return { week, digest, sessionId: event.id, before: { startsAt: current.startsAt, endsAt: current.endsAt, title: current.title },
      after: { startsAt: `${event.date}T23:00:00Z`, durationHours: 3, price: "$45", salesThroughEventEnd: true, title: event.titles[0], wines },
      warnings: plan.warnings, publicPath: `/en/experiences/wine-down-wednesday/sessions/${event.id}` };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 20000 });
}
export async function applyWdwRelease(week: string, digest: string, actorId: string) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "Series" WHERE "id" = ${WDW_SERIES_ID} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "Session" WHERE "seriesId" = ${WDW_SERIES_ID} ORDER BY "id" FOR UPDATE`;
    const { event, state, current, wines, digest: actual } = await baseline(tx, week);
    if (actual !== digest) fail("Records changed after preview. Preview again; nothing changed.");
    const input = inputFor(week), plan = buildManagementPlan(state, input);
    if (plan.blocked.length) fail(plan.blocked.join(" "));
    const next = plan.nextSessions.get(event.id) ?? current;
    await materializeSession(tx, plan.nextState, current, next, Object.keys(input.patch));
    const placements = Object.fromEntries(WDW_LOCALES.flatMap(locale => ["square", "portrait", "story", "card", "calendar", "ticket", "thumbnail", "host", "hero", "banner"].map(placement => [
      `artworkPlacement.${placement}.${locale}`, { mode: "override", value: `/campaigns/wdw-2027/${week}/${locale}/${placement}.webp` },
    ])));
    // Explicit session windows prevent a stale series-wide end date closing a future week.
    await tx.session.update({ where: { id: event.id }, data: { fieldModes: json({ ...(next.fieldModes as object), ...placements }), ticketSalesMode: "OVERRIDE", ticketSalesStartAt: null, ticketSalesEndAt: next.endsAt } });
    for (const [sortOrder, wine] of wines.entries()) {
      let menuId = wine.menuId;
      if (!menuId) {
        const key = wine.key as WineKey;
        const menu = await tx.venueMenuRecord.create({ data: {
          id: `wdw-wine-${key}`, venueSlug: "catch", menuType: "DRINKS", menuTitle: localized(wine.name), isHouseMenu: false, isPublished: true,
          sections: { create: { title: { en: "Featured wine", es: "Vino destacado", pt: "Vinho em destaque" },
            items: { create: { id: `wdw-wine-item-${key}`, name: localized(wine.name), producerName: wine.producer, tags: ["wine", "wdw-canonical"], price: null } } } },
        } });
        menuId = menu.id;
      }
      await tx.sessionMenuLink.upsert({ where: { sessionId_menuId: { sessionId: event.id, menuId } },
        create: { sessionId: event.id, menuId, sortOrder }, update: { sortOrder } });
    }
    await tx.auditLog.create({ data: { actorId, action: "wdw2027.programme.released", metadata: json({ week, digest, before: current, after: next, wineKeys: event.wines, release: "wdw-2027-v1" }) } });
    return { week, sessionId: event.id, startsAt: next.startsAt, endsAt: next.endsAt, wineCount: wines.length };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
}

async function mediaBaseline(tx: Prisma.TransactionClient, week: string) {
  const event = programme(week);
  const items = await tx.menuItemRecord.findMany({ where: { id: { in: event.wines.map(key => `wdw-wine-item-${key}`) } }, orderBy: { id: "asc" } });
  for (const key of event.wines) {
    const item = items.find(row => row.id === `wdw-wine-item-${key}`);
    const [name, producer] = WDW_WINES[key];
    if (!item || norm(text(item.name)) !== norm(name) || norm(item.producerName ?? "") !== norm(producer)) fail(`Review canonical wine identity before adding imagery: ${name}. Nothing changed.`);
  }
  return { event, items, digest: hash({ week, items, media: event.wines.map(key => WDW_WINE_MEDIA[key]) }) };
}

/** Content-only enrichment never changes schedules, inventory, prices or orders. */
export async function previewWdwMedia(week: string) {
  return prisma.$transaction(async tx => {
    const { event, items, digest } = await mediaBaseline(tx, week);
    return { week, digest, wines: event.wines.map(key => ({ name: WDW_WINES[key][0], image: wdwWineImage(key), context: WDW_WINE_MEDIA[key].context, before: items.find(item => item.id === `wdw-wine-item-${key}`)?.imageUrl })) };
  });
}

export async function applyWdwMedia(week: string, digest: string, actorId: string) {
  return prisma.$transaction(async tx => {
    const { event, items, digest: actual } = await mediaBaseline(tx, week);
    if (actual !== digest) fail("Wine records changed after preview. Preview again; nothing changed.");
    for (const key of event.wines) {
      const context = WDW_WINE_MEDIA[key].context;
      await tx.menuItemRecord.update({ where: { id: `wdw-wine-item-${key}` }, data: { imageUrl: wdwWineImage(key), description: { en: context[0], es: context[1], pt: context[2] } } });
    }
    await tx.auditLog.create({ data: { actorId, action: "wdw2027.wine-media.applied", metadata: json({ week, digest, before: items.map(item => ({ id: item.id, imageUrl: item.imageUrl, description: item.description })), wineKeys: event.wines, permission: "User confirmed catalogue reuse for website/social, 2026-12-01" }) } });
    return { week, wineCount: event.wines.length, mediaApplied: true };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
}
