# Referrer payout capture and manual settlement

## Product contract

Existing and newly created earning accounts retain referral attribution while bank setup is incomplete. Referrer, influencer and partner portals show a persistent payout task. The streetside host portal also shows it. `/my/beneficiary` saves account identifiers and bank metadata together, with confirmation and explicit authorization. Identifiers remain opaque, encrypted and masked; the legacy Banesco column is retained additively rather than renamed or re-encrypted wholesale. USD is the only offered payout currency. Finance must confirm each receiving destination and route; collecting information never makes the recipient bank-ready automatically.

`/admin/payouts/beneficiaries` includes active account coverage, including accounts with no beneficiary record. A Finance operator can explicitly send an individual secure-portal completion request. The action creates a durable in-app notification and requests email through the configured verified Resend sender. Email requests use a daily recipient idempotency key and log provider acceptance/failure. Provider acceptance is not inbox delivery. Demo-domain accounts are excluded; suspended accounts and profiles without a portal user are not messaged. Access repair stays in Users. No campaign is sent automatically at deployment.

## Payment sources and approval

Existing approved, unexported batches can prepare one payment per recipient. A one-recipient batch is supported. Exports, legacy closed records and attached downstream sub-commissions cannot be assumed settled or re-imported as new payments.

Referrers without an InfluencerProfile can prepare individual instructions directly from approved CommissionAllocation records with an explicit persisted rule version. The instruction claims the allocation transactionally (PROCESSING) and saves its rule/source/adjustment snapshot. An already bridged ledger allocation cannot enter the direct path. The ledger bridge locks the allocation and refuses a direct payment claim. No synthetic influencer role/profile or default commission is created. A different Finance operator approves an individual instruction. Source-less, unapproved and hardcoded-fallback allocations remain blocked.

## States and evidence

`AWAITING_APPROVAL → READY → SUBMITTED → SETTLED / FAILED`

The application does **not** transmit money. Finance transfers in the bank portal. Recording SUBMITTED requires the actual reference and receipt evidence. SETTLED requires a different reviewer, the matching submitted bank reference, exactly matching amount, nonfuture value date and statement/receipt evidence. A duplicate settlement reference on another instruction is rejected. State and audit/event writes share a serializable transaction. The instruction amount, source IDs and destination snapshot are preserved. Existing batch payments also append a uniquely anchored COMMISSION_PAID ledger entry; direct allocations become PAID only on confirmed settlement.

Changed bank coordinates/readiness block revealing or submitting a READY instruction. Finance may reprepare a READY or confirmed FAILED instruction using the newly reviewed destination; the previous destination remains encrypted in a retained event, and approval is required again. SUBMITTED/SETTLED instructions cannot be retried or replaced. A confirmed failure retry requires a reviewer other than the submitter. There is no blind timeout retry: uncertain bank outcomes stay submitted until investigated.

Finance sees the event trail and source IDs at `/admin/payouts`. Referrers see only their own masked instructions and public payment history at `/my/payments`; encrypted coordinates and Finance evidence notes are excluded from self-service API responses. Full coordinates are available only to authenticated Finance/SuperAdmin through an explicit audited action for a ready instruction. API responses use no-store.

## Bank adapter boundary and Gemini research review

The application is Next.js/TypeScript with Prisma/PostgreSQL. It already has an adapter seam under `src/server/payouts/exportFormats`; no parallel mock financial file system is required. The Banesco renderer stays fail-closed. A generic CSV is a report, not a validated bank instruction file. Manual payment recording and reconciliation do not depend on that renderer.

Official Panama evidence checked December 1, 2026:

- https://banesco.com.pa/banca-digital-empresas/ confirms supplier/payroll functionality, mobile approvals, integrated token, statement/receipt downloads and a ten-minute **inactivity** timeout.
- That public page does not specify accepted upload extension, field layout, field lengths, domestic routing format, API contract, API credentials or rejection-file schema.
- Venezuela's BanescOnline pages and Dominican Republic templates are not Panama serializer specifications. Do not implement the proposed 12-digit account or 9-digit routing validations on that basis.

Request from OKÜ's Banesco Panamá business executive: enabled payment product (supplier/third-party versus payroll), current versioned layout and sample accepted/rejected files, supported beneficiary destinations, routing catalogue and identifier requirements, debit-account agreement, encoding/precision/limits, approval workflow, duplicate handling, cutoff/value dates, fees, status/return format and any contracted API documentation. Verify serializer fixtures against the bank's nonfinancial validator before enabling export/submission. Future batch submission must preserve per-recipient results; file generation or acceptance is never settlement.

## Release and verification

Additive migration `20261201150000_referrer_payment_instructions` adds receiving country and the instruction/event tables, foreign keys, uniqueness and financial CHECK constraints. It deletes no existing users, commissions, beneficiaries or batches. Database changes must be applied before publishing code; runtime startup deliberately does not migrate. Pull the exact merged GitHub commit through Replit Shell, apply the reviewed migration to development and production separately, check that Replit proposes no destructive schema changes, publish, then verify live routes and masked responses.

Rollback: revert application code to the previous release, retain the additive tables and all payment/audit evidence. Never drop financial history to roll back a UI release.

Tests cover state guards, independent reviewers, stale bank destinations, evidence/amount/date/reference matching, secret-free responses, and refusal of exported legacy batches. The database-backed CI test is restricted to the local `oku_payout_ci` PostgreSQL database and exercises encrypted capture through direct-referrer settlement without an influencer profile. Historical migrations in the separate `oku_ci` database do not recreate TableSession; that existing history gap is not repaired by this release. CI still applies all migrations there, then provisions the complete approved schema in a second empty database for the relational payout test, including the new migration's CHECK constraints. Production prerequisites are inspected separately before applying the additive migration. No real bank transfer or production beneficiary is needed for verification.
