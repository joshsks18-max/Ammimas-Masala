# Launch report — Ammima's Masala ordering site

**Date:** 30 Nov 2026 · **Build:** Next.js 16.4.6 production build · **Verdict: NOT yet ready to accept real orders.** The application is complete and passes all automated checks in test mode, but live payment credentials, a domain, hosting, email, and several owner approvals are still needed (§4–5). Everything below was run for real; nothing is assumed.

## 1. What passed

### Automated suites (final run on the final code)
| Suite | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | ✅ 0 errors |
| ESLint | ✅ 0 errors (8 intentional warnings) |
| Unit tests (pricing, tax, PIN codes, delivery zones, hours/closures/pickup slots, TOTP RFC vectors, log redaction, input validation) | ✅ 26 / 26 |
| DB integration tests (real PostgreSQL) | ✅ 15 / 15 |
| Production build | ✅ |
| Playwright E2E + accessibility (production build, phone viewports) | ✅ 22 / 22 (J4 additionally repeated 5× — 5/5) |

### The six required journeys
Run in the **built-in test gateway**, which reproduces Razorpay's contract (order ids, `order_id|payment_id` checkout signature, signed `X-Razorpay-Signature` webhooks with `X-Razorpay-Event-Id`, and **every webhook delivered twice**). Not yet run against Razorpay's own test environment — see §3.

| # | Journey | Actual result |
|---|---|---|
| J1 | Customise a dish, pay, confirmation, staff update on tracking | ✅ Signature Chilli Powder 500 g + glass jar + gift wrap × 2: running total ₹245 → ₹285 → ₹630; cart survived refresh; server total ₹630 (GST incl., free Chennai delivery); paid with RuPay test card; tracking page "Order received"; cart cleared; DB stored unit price ₹315 and both modifiers; exactly 1 receipt email containing `/track#AM-…`; kitchen pressed Accept → Start preparing on the dashboard; customer's page showed "Being prepared" with timestamped "Accepted by the kitchen · Ammima's kitchen" |
| J2 | Customer closes the tab immediately after paying | ✅ Browser closed before redirect/verify. Webhook (delivered twice) released the order: **1** kitchen order, **1** `payment_events` row (duplicate recognised by event id), **1** receipt, **1** PAID event |
| J3 | Declined payment | ✅ Card 4000 0000 0000 0002 → back at checkout with "declined — nothing was charged"; cart and form details kept; failed payment recorded; **0** kitchen orders; retry reused the same order and succeeded |
| J3b | Delayed confirmation (extra) | ✅ "Confirming your payment…" + "Check again" + "Please don't pay again"; switched to "Order received" when the delayed provider event arrived |
| J4 | Two customers, last item | ✅ Both pressed Pay simultaneously for the last 1 kg pack: only **one** provider order was ever created (the other customer could not be charged); loser told before paying, sold-out line highlighted, other item kept and purchasable; stock ended at 0; menu showed the size sold out |
| J5 | Guest can't see another order; kitchen can't do owner actions | ✅ Forged tracking token → 404 (no data leaked); guest → 401 on staff APIs and redirected from `/staff`; cron endpoint 401 without secret; kitchen → **403** on cancel/refund, admin read, pause ordering, add staff, change price; cross-origin POST → 403; kitchen *can* mark sold out; owner → 200 |
| J6 | 320 px phone, 3D disabled, full purchase | ✅ Chromium with WebGL disabled: first screen shows dish photo, name, availability and "Order now"; no horizontal scroll; "View in 3D" shows a graceful "not supported" message; pickup order with UPI completed; **zero** requests for the 3D chunk |

Also verified by DB integration tests: concurrent duplicate confirmations (webhook + verify + reconcile at once) → exactly one release and one receipt; amount or currency mismatch → held + critical alert; late payment after expiry → refunded automatically if sold out, honoured if still available; missed webhook → reconciled by the sweep; second payment for an already-paid order → auto-refunded; stock can't go negative (DB constraint); email outage → order unaffected, retried with backoff, delivered after recovery; after 8 failures → alert; unacknowledged paid order → alert, auto-resolved on accept.

### Accessibility
- axe-core WCAG 2.0/2.1/2.2 A+AA: **0 violations** on home, menu, category, dish, cart, checkout, tracking, policies, staff login.
- Keyboard-only: skip link, visible focus rings, arrow-key size selection, add to cart — passed. Cart updates announced via a polite live region ("Added 2 × Signature Chilli Powder…"); checkout errors focus an `role="alert"` summary and set `aria-invalid` + `aria-describedby` on fields; all phone menu touch targets ≥ 44 px.
- Lighthouse accessibility **100** on every audited page. Light and dark colour schemes; `prefers-reduced-motion` disables 3D auto-rotation and animations.

### Performance (Lighthouse 12, mobile emulation: Moto G-class, slow 4G, 4× CPU; warm image cache)
| Page (3D closed) | Perf | LCP | CLS | TBT | Transfer |
|---|---|---|---|---|---|
| Home | 93 | 3.2 s | 0 | 70 ms | 374 KB |
| Menu | 95 | 2.8 s | 0 | 100 ms | 305 KB |
| Dish | 89 | 2.8 s | 0 | 320 ms | 257 KB |
| Checkout | 95 | 2.7 s | 0 | 110 ms | 261 KB |

Fixed during testing: dish-page CLS was **0.24** (web-font swap re-wrapped the breadcrumb) → **0** via self-hosted fonts with metric-matched fallbacks; home TBT 430 → 70 ms by trimming preloaded fonts.

**3D viewer open** (Pixel 7 emulation, slow 4G, 4× CPU, *software* WebGL/SwiftShader): +136 KB transferred (lazy chunk, gzip), interactive in 4.2 s, ~16 fps, 3.9 s of main-thread blocking during setup (halved from 7.6 s by optimising texture generation and shadow maps). Ordering stays usable while it's open. On a real phone GPU this will be considerably faster — **not measured on a physical device** (§3).

### SEO
Every category and dish has a stable URL (`/menu/{category}/{dish}`), unique title and description, one `<h1>`, canonical URL, Open Graph share image, and is server-rendered HTML. `sitemap.xml` lists home, menu, 3 categories, 6 dishes and policies. JSON-LD: `LocalBusiness` (name, phone, email, Chennai, Instagram — verified details only; opening hours deliberately omitted until approved), `Product` + `Offer` per dish, `BreadcrumbList`, `ItemList`. Checkout, cart, tracking, staff and payment pages are `noindex` + `no-store` + `no-referrer`, and access-controlled. Lighthouse SEO is 63–69 **only** because staging intentionally blocks crawlers (`is-crawlable` is the sole failing audit); `SITE_MODE=live` switches robots.txt to allow the public pages.

### Security & operations
OWASP ASVS L2 review in `docs/SECURITY.md`. Production `npm audit`: 0 vulnerabilities. Secret scan: clean. Security headers and per-request CSP nonce verified on the running build. Backup → restore round-trip verified (7 orders / 6 products identical). `/api/health` returns 200 when healthy and 503 on critical alerts/stalled sweep. Sweep endpoint rejects requests without the cron secret.

## 2. What failed
Nothing is failing in the final run. Defects found **and fixed** during testing: dish-page layout shift (0.24), 27 px horizontal overflow at 320 px, cart button accessible-name mismatch, 32 px brand link touch target, checkout error helpers remounting on every render, and a regression where the Pay button could briefly be pressed against a stale total right after removing an item (the server rejected it safely, but the customer saw a confusing "total changed" message).

## 3. Untested
- **Razorpay's real test environment** — no Razorpay keys were available. The integration follows Razorpay's documented REST API, signature and webhook formats, and the mock reproduces them, but the six journeys must be re-run with `PAYMENT_PROVIDER=razorpay` + `rzp_test_…` keys + a real webhook before launch (RuPay test card, UPI `success@razorpay` / `failure@razorpay`).
- Razorpay refunds API against a real account (refund logic tested against the mock).
- Real email delivery via Resend (tested with the development mailbox and a simulated outage).
- Physical phones (iOS Safari, Android Chrome) and real GPUs for the 3D viewer; screen readers (VoiceOver/TalkBack) by a human — automated checks only.
- Production hosting, CDN, HTTPS/HSTS on a real domain, the platform scheduler, uptime monitor and alert webhook.
- Load testing beyond the concurrency tests.
- Independent penetration test.

## 4. Sample content still in staging (needs owner approval)
Shown on the site behind a "Staging preview" banner; tracked in *Owner settings → Launch approvals*.
| Item | Current sample | Source |
|---|---|---|
| Prices (250 g / 500 g / 1 kg + 200 g free) | ₹95–₹950 | Owner's previous site — please re-confirm |
| Add-ons | Reusable glass jar +₹40, gift wrap + note +₹30 | **Invented sample** |
| Stock counts | 3–40 per size | Sample |
| Opening hours | Mon–Fri 10:00–19:00, Sat 10:00–17:00, Sun closed; dispatch cut-off 14:00 | **Sample** |
| Pickup address | "Exact address shared after the owner approves it" | **Missing** |
| Delivery zones/fees | Chennai & Tamil Nadu free; rest of India free (matches old "free shipping"); NE/J&K/Ladakh/islands ₹150, free above ₹1,999; APO/FPO PINs refused | Sample |
| Tax | Prices treated as **GST-inclusive at 5%** with HSN codes | **Requires GSTIN** — if not GST-registered, set tax mode to `none` |
| Ingredients | From old site descriptions; curry masala ingredients **unknown** | Owner to supply full lists |
| Allergens | Ghee: contains milk. All others shown as **"Unknown — not yet declared"**; cross-contact unknown for all | Owner to declare |
| Storage / shelf life | Unknown for all products | Owner to supply |
| Shipping, refund & privacy policies | Draft wording | Owner (and ideally a lawyer) to approve |
| Photos | Reused from the old site | Rights to be confirmed; real product photos recommended (`docs/ASSETS.md`) |
| 3D model | Procedural, labelled stand-in | Optional scan (`.glb`) |

## 5. What the owner must supply / configure before real orders
1. **Razorpay account** with completed KYC: test keys (to run §3), then **live** `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`, live webhook secret; RuPay/UPI/cards enabled; automatic capture on; settlement bank account.
2. **GSTIN** (or confirmation the business is below the threshold → tax mode `none`) and **FSSAI licence number** (shown in the footer once set).
3. **Domain name** and DNS access; hosting account (Vercel/Netlify) and a managed PostgreSQL in Mumbai with PITR.
4. **Email:** Resend account (or alternative) + verified sending domain; an alert inbox (`ALERT_EMAIL`).
5. Production secrets: `TRACKING_SECRET`, `APP_ENCRYPTION_KEY`, `CRON_SECRET`, `PAYMENT_WEBHOOK_SECRET`; a scheduler hitting `/api/cron/sweep` every 1–2 min; an uptime monitor on `/api/health`.
6. Owner and kitchen staff emails; each person enrols an authenticator app at first sign-in.
7. Approval of everything in §4, including the pickup address, hours, delivery fees, allergen declarations and policies.
8. Courier arrangement for pan-India dispatch (tracking numbers can be posted as a customer message from the dashboard).

When 1–7 are done: re-run the six journeys in Razorpay test mode, switch to live keys, set `SITE_MODE=live`, place and refund one real low-value order, then launch.
