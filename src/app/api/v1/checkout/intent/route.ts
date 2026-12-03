import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { prisma } from "@/lib/prisma";
import { getOptionalSession } from "@/server/auth/session";
import { reserveCatalogCapacityInTransaction } from "@/server/commerce/capacity";
import { lockSessionInventory } from "@/server/commerce/sessionInventory";
import { purchasedEntitlements } from "@/server/commerce/sessionProducts";
import { Prisma } from "@prisma/client";
import { getEventReferrerByCode } from "@/server/events/eventReferrerService";
import { resolveActorFromCode } from "@/server/referrals/referralActorService";
import { assertCheckoutCatalogPolicy, CatalogPolicyError } from "@/server/commerce/catalogPolicy";
import { createGuestCheckoutCredential } from "@/server/commerce/guestCheckout";
import { createCheckoutHold, expireCheckoutHoldsForSession } from "@/server/commerce/checkoutHold";
import { gatePublicPostAsync } from "@/server/rateLimit";
import { calculateTicketUnitPrice } from "@/server/commerce/ticketPricing";
import { priceCheckoutCharges } from "@/server/commerce/checkoutFinance";
import { checkoutEmailsMatch } from "@/lib/checkoutContact";
import { sessionSalesAllowed } from "@/server/events/sessionSalesPolicy";

const Body = z.object({
  eventSalesCode: z.string().max(80).optional(),
  sessionId: z.string(),
  expectedTotalCents: z.number().int().nonnegative().optional(),
  items: z.array(z.object({
    ticketTypeId: z.string().optional(),
    addonId: z.string().optional(),
    qty: z.number().int().positive(),
  }).refine((item) => Boolean(item.ticketTypeId) !== Boolean(item.addonId), {
    message: "Each item must be one ticket or one add-on.",
  })).min(1),
  couponCode: z.string().optional(),
  attributionId: z.string().optional(),
  // Optional event referrer code scanned from QR or link (NOT a CompensationPlan code)
  eventReferrerCode: z.string().optional(),
  // Unified ReferralLink code (preferred path going forward — resolves to
  // a ReferralActor + ReferralAssignment so the new wallet/assignment UX
  // can credit the right offer when commissions are computed).
  referralCode: z.string().optional(),
  // Source hint so analytics know how the user arrived
  attributionSource: z.enum(["EVENT_REFERRER_QR", "EVENT_REFERRER_LINK", "DIRECT"]).optional(),
  guest: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
    phone: z.string().trim().min(5).max(32).optional(),
    locale: z.enum(["en", "es", "pt"]).optional(),
    marketingEmailConsent: z.boolean().optional().default(false),
  }).optional(),
});

export async function POST(req: Request) {
  try {
    const rawBody = await req.json();
    const gate = await gatePublicPostAsync(req, rawBody, "checkout-intent", { limit: 8, windowMs: 10 * 60_000, requireDistributed: true });
    if (!gate.ok) return gate.response;
    const body = Body.parse(rawBody);
    const salesMember = body.eventSalesCode ? await prisma.eventSalesMember.findUnique({where:{code:body.eventSalesCode},include:{team:true}}) : null;
    const seller = salesMember ? await prisma.user.findUnique({where:{id:salesMember.userId},select:{status:true}}) : null;
    const manager = salesMember ? await prisma.user.findUnique({where:{id:salesMember.team.managerUserId},select:{status:true}}) : null;
    if (body.eventSalesCode && (!sessionSalesAllowed(salesMember, body.sessionId)||seller?.status!=="ACTIVE"||manager?.status!=="ACTIVE")) return NextResponse.json({ok:false,error:"EVENT_SALES_SCOPE_MISMATCH"},{status:409});
    const auth = await getOptionalSession();
    if (!auth && !body.guest) return NextResponse.json({ ok: false, error: "Guest contact details are required." }, { status: 400 });
    const account = auth ? await prisma.user.findUnique({ where: { id: auth.userId }, select: { email: true } }) : null;
    if (auth && (!account?.email || (body.guest && !checkoutEmailsMatch(account.email, body.guest.email)))) {
      return NextResponse.json({ ok: false, error: "CHECKOUT_ACCOUNT_MISMATCH", message: "Use your signed-in account email for this purchase. To book with another email, sign out first and restart checkout." }, { status: 409 });
    }
    const guestUser = auth ? null : await prisma.user.upsert({
      where: { email: body.guest!.email }, update: {},
      create: { email: body.guest!.email, name: body.guest!.name, phone: body.guest!.phone }, select: { id: true },
    });
    const userId = auth?.userId ?? guestUser!.id;

    await expireCheckoutHoldsForSession(body.sessionId);

    return await prisma.$transaction(async tx => {
    await lockSessionInventory(tx, body.sessionId);
    // Validate identity, product scope, visibility, access, sale windows, and
    // per-product inventory before any capacity is reserved or order is made.
    const catalog = await assertCheckoutCatalogPolicy({ userId, sessionId: body.sessionId, items: body.items, db: tx });

    const ticketTypes = catalog.tickets;
    const addons = catalog.addons;

    // Compute subtotal
    const membershipDiscountBps = (catalog.membership?.benefitsJson as { discountBps?: number } | null)?.discountBps;
    const subtotalCents = body.items.reduce((sum, item) => {
    const ticket = item.ticketTypeId ? ticketTypes.find(t => t.id === item.ticketTypeId) : undefined;
    const addon = item.addonId ? addons.find(a => a.id === item.addonId) : undefined;
    const unitPrice = ticket
      ? calculateTicketUnitPrice({
          ticket,
          sessionPriceCents: catalog.session.ticketPrices.find((price) => price.ticketTypeId === ticket.id)?.priceCents,
          membershipDiscountBps,
          applyMembershipDiscount: catalog.session.series.membershipRuleMode === "MEMBERS_DISCOUNT",
        })
      : (addon?.priceCents ?? 0);
    return sum + unitPrice * item.qty;
    }, 0);

    const { feesCents, taxCents, totalCents, financeRule } = await priceCheckoutCharges(subtotalCents);
    if (body.expectedTotalCents !== undefined && body.expectedTotalCents !== totalCents) {
      return NextResponse.json({ ok: false, error: "PRICE_CHANGED", message: "The price has changed. Please review a fresh quote before paying." }, { status: 409 });
    }

    // Reserve capacity atomically only after policy has passed.
    await reserveCatalogCapacityInTransaction(tx, {
      sessionId: body.sessionId,
      ticketItems: body.items.filter((item) => item.ticketTypeId).map((item) => ({ id: item.ticketTypeId!, qty: item.qty })),
      addonItems: body.items.filter((item) => item.addonId).map((item) => ({ id: item.addonId!, qty: item.qty })),
    });

    const session = catalog.session;
    const series = session.series;

    // Resolve event referrer assignment (SYSTEM 2 — paid by influencer, NOT OKU)
    let eventReferrerAssignmentId: string | undefined;
    let referralAssignmentId: string | undefined;
    let resolvedAttributionSource: string = body.attributionSource ?? "DIRECT";

    if (body.eventReferrerCode && !salesMember) {
    const referrerAssignment = await getEventReferrerByCode(body.eventReferrerCode);
    if (
      referrerAssignment &&
      referrerAssignment.status === "ACTIVE" &&
      // Verify scope: series-level referrer must match this series
      (!referrerAssignment.seriesId || referrerAssignment.seriesId === series.id)
    ) {
      eventReferrerAssignmentId = referrerAssignment.id;
      resolvedAttributionSource = body.attributionSource ?? "EVENT_REFERRER_LINK";
    }
    }

  // Unified ReferralLink resolution (Task #104). Coexists with the legacy
  // eventReferrerCode path: we record BOTH ids when available so historical
  // ledgers keep working and the new assignment-driven UX can read the
  // canonical id. Scope-mismatched links are silently ignored — the order
  // still flows, attribution simply stays DIRECT/legacy.
    if (body.referralCode && !salesMember) {
    const resolved = await resolveActorFromCode(body.referralCode.toUpperCase());
    if (resolved?.assignment && resolved.assignment.isActive) {
      const a = resolved.assignment;
      const scopeOk =
        a.scopeType === "GLOBAL" ||
        (a.scopeType === "SERIES" && a.scopeId === series.id) ||
        (a.scopeType === "VENUE" && !!series.venueId && a.scopeId === series.venueId);
      if (scopeOk) {
        referralAssignmentId = a.id;
        if (resolvedAttributionSource === "DIRECT") {
          resolvedAttributionSource = "EVENT_REFERRER_LINK";
        }
      }
    }
    }

  // Determine influencer attribution from series host or commercial owner
    const attributedInfluencerId =
    salesMember ? undefined : series.commercialOwnerInfluencerId ?? series.influencerId ?? undefined;

  // If attributed to an event referrer, also set influencer source
    if (eventReferrerAssignmentId && attributedInfluencerId) {
    resolvedAttributionSource = body.attributionSource ?? "EVENT_REFERRER_LINK";
    } else if (attributedInfluencerId) {
    resolvedAttributionSource = "INFLUENCER_HOST";
  }

    // Keep the payment intent authoritative and aligned with the quote shown
    // to the guest.  Amounts are calculated server-side; the browser never
    // supplies a payable total.

    const order = await tx.order.create({
    data: {
      eventSalesMemberId: salesMember?.id,
      userId,
      seriesId: series.id,
      sessionId: session.id,
      status: "PENDING",
      entitlementSnapshot: purchasedEntitlements(session),
      checkoutLocale: body.guest?.locale ?? "en",
      subtotalCents,
      feesCents,
      taxCents,
      totalCents,
      currency: "USD",
      events: { create: { eventType: "OTHER", eventLabel: "checkout-finance-snapshot", eventPayload: financeRule } },
      couponCode: body.couponCode,
      attributionId: body.attributionId,
      // SYSTEM 1: OKU pays the influencer based on commissionRateBps
      attributedInfluencerId,
      // SYSTEM 2: Influencer pays their event referrer (separate ledger)
      attributedEventReferrerAssignmentId: eventReferrerAssignmentId,
      // Unified ReferralAssignment attribution (Task #104) — coexists with
      // the legacy field so refund/reporting can read either id.
      attributedReferralAssignmentId: referralAssignmentId,
      attributionSource: resolvedAttributionSource as never,
    },
  });

    const checkoutHoldExpiresAt = await createCheckoutHold(order.id, tx);
    const guestCredential = auth ? null : await createGuestCheckoutCredential(order.id, tx);
    if (body.guest) await tx.orderEvent.create({ data: {
      orderId: order.id, eventType: "ORDER_CREATED", eventLabel: "guest-checkout-contact",
      eventPayload: { email: body.guest.email, name: body.guest.name, phone: body.guest.phone ?? null, locale: body.guest.locale ?? "en", marketingEmailConsent: body.guest.marketingEmailConsent },
    }});

    await tx.orderLineItem.createMany({
    data: body.items.map(i => {
      const tt = i.ticketTypeId ? ticketTypes.find(t => t.id === i.ticketTypeId) : undefined;
      const addon = i.addonId ? addons.find(a => a.id === i.addonId) : undefined;
      const product = tt ?? addon!;
      const unitPriceCents = tt
        ? calculateTicketUnitPrice({
            ticket: tt,
            sessionPriceCents: catalog.session.ticketPrices.find((price) => price.ticketTypeId === tt.id)?.priceCents,
            membershipDiscountBps,
            applyMembershipDiscount: catalog.session.series.membershipRuleMode === "MEMBERS_DISCOUNT",
          })
        : product.priceCents;
      return {
        orderId: order.id,
        itemType: tt ? "ticket" : "addon",
        ticketTypeId: tt?.id,
        addonId: addon?.id,
        nameSnapshot: product.name,
        qty: i.qty,
        unitPriceCents,
        totalCents: unitPriceCents * i.qty,
      };
    })
  });

    return NextResponse.json({ ok: true, data: {
      intentId: order.id, orderId: order.id, totalCents: order.totalCents, currency: order.currency,
      checkoutHoldExpiresAt: checkoutHoldExpiresAt.toISOString(),
      confirmationEmail: account?.email ?? body.guest!.email,
      ...(guestCredential ? { guestCheckoutToken: guestCredential.token } : {}),
    } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return NextResponse.json({ ok: false, error: "INVENTORY_CHANGED", message: "Availability changed. Review a fresh quote." }, { status: 409 });
    if (error instanceof CatalogPolicyError) {
      return NextResponse.json({ ok: false, error: error.code, message: error.message }, { status: error.status });
    }
    throw error;
  }
}
