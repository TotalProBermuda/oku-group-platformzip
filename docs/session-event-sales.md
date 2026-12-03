# Single-session paid-ticket teams

Admin setup: `/admin/event-sales`. Partner/team workspace: `/my/event-sales`.
Managers get a direct sales link and may invite team members. Sellers see only
their own link and PAID-order totals. Existing Entity/User records are reused;
no general partner, host, guest-list, bank or commission permission is granted.

An opaque `/event-ticket/[code]` link redirects to one checkout session. The
checkout intent independently validates the exact session, member/team active
flags, and active manager/seller accounts. Removing/changing the session in a
URL cannot credit another date. Orders retain `eventSalesMemberId`; no commission
assignment is created, and the legacy commission router explicitly skips these
orders. Paid orders, ticket quantities and gross USD paid totals are reported;
pending, cancelled and refunded orders are excluded. This is sales attribution,
not a payable ledger. No automatic guest invitation or complimentary ticket is
issued. Team emails use the existing localized, one-time passwordless pipeline.

The new team/member identity references intentionally follow the platform's
FK-less identifier convention. They are validated on provisioning, checked on
sign-in/checkout, and never cascade-delete financial history. Team/member
records are retained when inactive. Do not repurpose the restaurant-wide legacy
Partner Commerce channel or operational delegate seats for these links.

Release: merge passing GitHub PR, pull exact source in Replit, back up any local
generated changes, apply ONLY additive migration `20261203010000_session_event_sales`
after inspecting migration status, register it as applied, then publish. Never
run `db push`, reset, or broad pending migrations against production. Before
publication the old client ignores the added column/tables. Rollback keeps the
schema and historical rows; republish the previous source without dropping data.

Production setup for Jan 6 2027 uses the existing HSC/Trésors entities and active
managers, with explicit session ID `cmvaxlw5o000221rdoe2uixur`. No seed or automatic
account invitation runs at startup. Verify both links in EN/ES/PT and that the
checkout date stays Jan 6. Do not perform a real purchase as a smoke test.
