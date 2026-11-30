# Ammima's Masala — online ordering

Production-ready ordering site for **Ammima's Masala**, an FSSAI-certified home kitchen in Chennai selling homemade ghee, the All-in-One Curry Masala, Signature Chilli Powder, turmeric and fresh pastes, delivered across India or collected in Chennai.

| | |
|---|---|
| Storefront | Server-rendered menu, category and dish pages; dish configurator (sizes, packaging, gift add-ons, quantity) with a live running total; persistent guest cart; guest checkout for delivery (PIN-code validation, zones, fees) or pickup (time slots from opening hours) |
| Payments | **Razorpay** Standard Checkout (RuPay cards, UPI, Visa/Mastercard, netbanking) in INR. Card data never touches this app. Signed webhooks, server-side amount/currency/order checks, idempotent processing, automatic refunds when an order can't be fulfilled |
| Kitchen | Phone-friendly staff dashboard with mandatory two-factor sign-in, OWNER/KITCHEN roles, order board, sold-out toggles, estimates, status updates, owner settings |
| Customers | Private tracking link (on confirmation page and in the receipt email) with a timestamped timeline of staff/provider events, plus a "report a problem" option |
| Ops | Background sweep (payment reconciliation, reservation expiry, email retries, alerts), `/api/health` for uptime monitoring, alert emails/webhooks |

**Stack:** Next.js 16 (App Router, TypeScript, server-rendered) · PostgreSQL via Drizzle ORM (SQL migrations in `drizzle/`) · Razorpay REST API · Resend for email · three.js (loaded only on demand) · Vitest + Playwright + axe-core.

> This replaces the previous static Vite site (ammimas-masala.netlify.app), which had no backend, database or payments, so the ordering system is a fresh Next.js build. Product names, descriptions, pack sizes, prices, phone, email and the "1 kg + 200 g free" offer were carried over from it.

## Documents

- [docs/OPERATIONS.md](docs/OPERATIONS.md) — deployment, Razorpay setup, scheduler, rollback, backup & restore, alerts
- [docs/STAFF_GUIDE.md](docs/STAFF_GUIDE.md) — short guide for the owner and kitchen staff
- [docs/SECURITY.md](docs/SECURITY.md) — OWASP ASVS review, scan results, open risks
- [docs/ASSETS.md](docs/ASSETS.md) — image, font and 3D asset sources and licences
- [docs/LAUNCH_REPORT.md](docs/LAUNCH_REPORT.md) — what passed, failed, was untested, and what the owner must supply

## Local development

Requirements: Node 22+, PostgreSQL 14+.

```bash
cp .env.example .env.local        # then fill in values (defaults work for local dev)
createdb ammimas
npm install
npm run db:migrate
SEED_OWNER_PASSWORD='choose-a-strong-one' SEED_KITCHEN_PASSWORD='another-strong-one' npm run db:seed
ENABLE_INPROCESS_SWEEP=1 npm run dev
```

Open http://localhost:3000 for the shop and http://localhost:3000/staff for the dashboard (sign in as `owner@ammimas.test`; you'll be asked to set up an authenticator app on first sign-in).

With `PAYMENT_PROVIDER=mock`, checkout goes to a built-in **test gateway** that mimics Razorpay exactly (signatures, webhooks — delivered twice on purpose — and test cards):

| Test input | Result |
|---|---|
| RuPay `6074 8200 0000 0006`, Visa `4111 1111 1111 1111`, UPI `success@razorpay` | success |
| `4000 0000 0000 0002`, UPI `failure@razorpay` | declined |
| `4000 0000 0000 3220`, UPI `pending@razorpay` | bank confirms ~20 s later |

The mock gateway is refused whenever `SITE_MODE=live`.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:generate` | Generate a new SQL migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Seed catalogue, settings and first staff accounts (idempotent) |
| `npm run staff -- <cmd>` | Staff admin from a terminal: `list`, `create`, `set-password`, `reset-mfa`, `deactivate` |
| `npm test` | Unit + integration tests (needs a `ammimas_test` database) |
| `npm run build && npm run test:e2e` | Playwright launch journeys + accessibility checks (needs `ammimas_e2e`) |
| `npm run scan:secrets` | Secret scan of tracked files |
| `npm run audit:deps` | Production dependency audit |
| `scripts/backup.sh` | Logical backup / restore (see OPERATIONS) |

## How an order flows

```
cart (browser, IDs only) ──► POST /api/quote ─ server prices, tax, delivery fee, availability
                           ► POST /api/checkout ─ validate, re-price, check total the customer saw,
                                                  reserve stock atomically (row-level, never < 0),
                                                  create Razorpay order (amount from DB)  ─ idempotency key
Razorpay Checkout (RuPay/UPI/cards) ─┬─► browser → /api/checkout/verify (signature + fetch payment)
                                     ├─► webhook  → /api/payments/webhook (HMAC, event-id dedupe)
                                     └─► sweep    → reconcile with Razorpay every minute
                       all three call confirmPayment(): row lock → amount+currency+order check →
                       PENDING → PAID exactly once → receipt email queued once (dedupe key)
Kitchen dashboard (PAID+) ─► Accept → Preparing → Ready for pickup | Out for delivery → Completed
Customer tracking (/track#token) shows only saved events; it never advances on a timer.
```

Unpaid reservations expire after `RESERVATION_MINUTES` (default 20). A payment that arrives after expiry is honoured if stock is still available; otherwise it is refunded automatically and never reaches the kitchen.
