# Ammima's Masala — online ordering

Production-ready ordering site for Ammima's Masala, a home kitchen in Chennai selling homemade ghee,
masalas and fresh pastes, with pickup in Chennai and courier delivery across India. Prices are in INR
and payments run through Razorpay hosted Checkout (RuPay, UPI, other cards and netbanking).

| Doc | For |
| --- | --- |
| [docs/STATUS.md](docs/STATUS.md) | **Start here (Dec 2026):** what works, what is simulated or not built, verification results, and the owner decisions still needed |
| [docs/LAUNCH_REPORT.md](docs/LAUNCH_REPORT.md) | What passed, what failed, what wasn't tested, and what the owner must supply before launch |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Hosting, environment, Razorpay setup, scheduler, alerts, rollback, backup & restore |
| [docs/STAFF_GUIDE.md](docs/STAFF_GUIDE.md) | Short guide for the owner and kitchen staff |
| [docs/SECURITY.md](docs/SECURITY.md) | OWASP ASVS review, scans, accepted risks |
| [docs/ASSETS.md](docs/ASSETS.md) | Where every image, font and 3D model came from, its licence, and what to replace |

## Stack

- **Next.js 16 (App Router, server-rendered) + React 19 + TypeScript (strict)**, Tailwind CSS v4
- **PostgreSQL 16 via Prisma 6** (managed Postgres such as Neon, Supabase or AWS RDS in production)
- **Razorpay** Orders API + hosted Checkout + signed webhooks. A Razorpay-compatible **local test gateway**
  (`PAYMENT_PROVIDER=mock`) is built in for development and automated tests; it refuses to run when
  `APP_ENV=production`.
- three.js (loaded only when a customer taps "View in 3D"), argon2id, TOTP two-step verification,
  Vitest + Playwright.

## How "dishes / kitchen / pickup" were adapted to a packaged-goods shop

The brief was written for a restaurant. Ammima's Masala sells jars and packs, so:

- **Dish → product with pack sizes.** Sizes are 500 g and 1 kg (from `data/catalogue.json`); add-ons are an optional
  handwritten message card, and gift wrap once the owner sets its price.
- **Kitchen → Ammima's kitchen / packing.** Status steps are *Payment confirmed → Accepted → Packing →
  Ready for pickup* or *Out for delivery (handed to courier) → Completed*. Staff enter an ETA as a pickup
  time or an expected delivery date, plus optional courier name and tracking number.
- **Pickup** is collection from the Chennai kitchen in hourly slots within opening hours.
  **Delivery** is by courier to any serviceable Indian PIN code, with the fee set by zone (Chennai,
  Tamil Nadu & Puducherry, rest of India, remote regions).
- **Sold out** is per pack size, with optional stock counts so the last jar can't be sold twice.

## Quick start (local)

Requires Node 22+ and PostgreSQL 16.

```bash
cp .env.example .env          # set DATABASE_URL; leave PAYMENT_PROVIDER=mock
npm ci
npx prisma migrate deploy
npm run db:seed               # confirmed catalogue (data/catalogue.json), sample hours and delivery zones, two dev staff accounts
npm run dev                   # http://localhost:3000   staff: http://localhost:3000/staff
```

Dev staff accounts (created only outside production): `owner@ammima.test` / `dev-owner-password-1`
and `kitchen@ammima.test` / `dev-kitchen-password-1`. Each sets up two-step verification on first
sign-in.

In development the payment page opens the local test gateway, where you can choose *success*,
*decline*, *cancel* or *delayed confirmation*. Emails are written to `.mail/` instead of being sent.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Develop, build for production, serve the build |
| `npm run typecheck` / `lint` | TypeScript and ESLint (incl. React Compiler rules) |
| `npm test` | 53 unit + integration tests against a throwaway database |
| `npm run test:e2e` | Seven browser journeys in Chromium against a fresh database (set `PW_CHROMIUM_PATH` if Chromium isn't installed by Playwright) |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:seed` | Catalogue from `data/catalogue.json` and sample settings (idempotent; never overwrites edited prices) |
| `npm run catalogue:apply` | Import `data/catalogue.json` into an existing database; reports price differences (`-- --prices` to overwrite) |
| `npm run staff:create -- --email … --name … --role OWNER` | Create the first owner account in production (password typed at a hidden prompt); `--reset` resets password + MFA |
| `npm run assets:images` / `assets:model` | Regenerate optimized product images / the preview 3D jar |

## Layout

```
prisma/              schema, migrations (incl. CHECK constraints), seed (sample menu data)
src/app/(store)/     public storefront, cart, checkout, payment, order tracking, policies
src/app/staff/       staff sign-in, MFA, orders board, products, alerts, settings
src/app/api/         cart quote, checkout, payment callback, Razorpay webhook, order refresh/contact, cron tick
src/lib/orders/      checkout (server pricing + stock reservation), payment processing, maintenance jobs
src/lib/payments/    Razorpay client, signature checks, local test gateway
src/lib/auth/        argon2 passwords, TOTP, sessions
src/lib/notify/      outbox emails with retry
tests/               unit, integration, e2e (Playwright)
docs/                launch report and operations docs
```
