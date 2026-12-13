# Launch report: Ammima's Masala ordering site

*Status on 30 Nov 2026: the code is ready for staging. It is **not ready for live orders** until the
owner supplies the items in section 4 and repeats the payment journeys on Razorpay's own test mode.*

All results below come from actual runs on the production build (`next build` + `next start`, Node 22,
PostgreSQL 16) in the build environment. Nothing is reported as passed that wasn't run.

## 1. Passed

### Build and automated tests

| Check | Result |
| --- | --- |
| `npm run build` (production) | ✅ Passes |
| `npm run typecheck` (strict) and `npm run lint` | ✅ Clean |
| `npm test`: 45 unit + integration tests on a throwaway Postgres DB | ✅ 45/45 (run 3× in a row, all green) |
| `npm run test:e2e`: the six journeys in Chromium (Pixel 7 profile, plus 320×568) | ✅ 6/6 (+2 staff sign-in setups), 25.8 s |
| `npm audit` | ✅ 0 vulnerabilities |
| Secret scan (detect-secrets) | ✅ No real secrets (test fixtures and placeholders only) |

### The six journeys (browser, test payment environment = built-in Razorpay-compatible simulator)

| # | Journey | What was checked | Result |
| --- | --- | --- | --- |
| 1 | Customise, pay, confirm, see staff update | Pick pack size + gift box + note, quantity, running total; cart survives a reload; guest checkout with delivery PIN; fee shown before paying; pay; confirmation page + receipt email with private tracking link; staff accepts with ETA and moves to Packing; customer's tracking page shows the timestamped updates | ✅ |
| 2 | Customer closes the tab right after paying | Webhook alone releases the order: exactly **one** paid order on the staff board and **one** receipt email, despite duplicate webhooks | ✅ |
| 3 | Declined payment | Customer sees "Payment didn't go through", can retry; cart kept; nothing on the staff board; no email | ✅ |
| 4 | Two customers race for the last jar | One is charged; the other is told *which* item sold out **before** paying and is never charged; product page then shows Sold out | ✅ |
| 5 | Privacy and roles | A guest can't open another order by guessing; kitchen staff are refused on owner-only screens and actions | ✅ |
| 6 | Whole purchase with WebGL disabled at 320 px | First screen shows the ghee photo, name, pickup/delivery and *Order now* without scrolling; menu, cart, checkout, payment and confirmation all work without 3D | ✅ |

Also covered by integration tests: duplicate and racing webhooks, bad signature, amount/currency/reference
mismatch (flagged, never sent to the kitchen), delayed UPI confirmation picked up by the reconcile job
without any webhook, reservation expiry, a late payment after the last jar was resold (automatic full
refund), receipt email failing then retrying, alert after the final email attempt, alert for a paid order
not accepted within 30 min of opening hours (silent overnight), rate limiting, MFA required for every
staff action, owner-only actions, double-tap on status buttons, owner resetting a staff member.

### Accessibility, SEO and performance (Lighthouse 12, mobile emulation, 3D closed)

| Page | Performance | Accessibility | Best practices | LCP | CLS | Page weight |
| --- | --- | --- | --- | --- | --- | --- |
| Home `/` | 91 | 100 | 100 | 3.4 s | 0 | 440 KB |
| Shop `/shop` | 95 | 100 | 100 | 2.9 s | 0 | 483 KB |
| Ghee `/products/homemade-ghee` | 94 | 100 | 100 | 2.9 s | 0 | 349 KB |
| Checkout `/checkout` | 96 | 100 | 100 | 2.6 s | 0 | 334 KB |

- **SEO:** 100 on Home and Ghee with production settings. Staging scores ~66 **on purpose**: staging is
  `noindex` and `robots.txt` disallows everything so sample prices never get indexed. Production serves
  `index, follow`, a sitemap of 15 public URLs, canonicals, titles, one `h1` per page, share images,
  Product + Breadcrumb data, and LocalBusiness data (opening hours only after the owner approves).
  Cart, checkout, payment, tracking and staff pages send `noindex` + `no-store`.
- **3D opened** (Pixel 7, 4× CPU slowdown, ~1.6 Mbps, software WebGL): +234 KB downloaded only on tap;
  photo → interactive model in **1.6 s** on Home and **1.5 s** on the Ghee page; ~35–40 fps. Rotate by drag,
  touch, or arrow keys; zoom with pinch, wheel or +/−; R resets; Esc closes. Reduced-motion turns off
  auto-spin; no WebGL or Save-Data/2G shows the photo with an explanation instead.
- Keyboard-only use, visible focus, form labels and errors, screen-reader announcements (cart updates,
  payment status, form errors), 44 px touch targets and colour contrast were checked by the automated
  audits and the journeys. Fixed during this review: small footer links, the 3D button's accessible name,
  a lazy-loaded first shop image, and a font-swap layout shift.

## 2. Failed / known issues

None of the automated checks fail. Known limitations:

- **Home page LCP is 3.4 s** on Lighthouse's slow-4G profile (target ≤ 2.5 s). The hero photo is the
  largest element; a real, lighter product photo and a CDN in Mumbai should bring it down. Re-measure on
  the live domain.
- **Product photos are delivered at 750 px** on high-density phones where 1080 px would be ideal, because
  the source images are only 960 px wide. Fixed automatically once higher-resolution photos are supplied.
- There's no screen for editing **delivery zones** (fees by PIN code). They're set in `prisma/seed.ts`
  or by SQL. A simple editor can be added if fees will change often.
- Policies (shipping, refunds, privacy, terms) are **drafts** written from the old site's wording and
  must be reviewed by the owner.

## 3. Not tested

- **Real Razorpay test mode.** Razorpay's servers couldn't be reached from the build environment and no
  test keys were provided. The payment code follows Razorpay's documented Orders, Checkout, webhook and
  signature formats, and the journeys ran against a built-in simulator that mimics them. **Before launch,
  repeat journeys 1–4 on staging with `rzp_test_…` keys**, including a RuPay test card, a UPI test VPA,
  a failed payment and a webhook redelivery from the Razorpay dashboard.
- **Real email delivery** (SMTP/SPF/DKIM). Emails were written to files in tests.
- **Real devices and screen readers.** Automated checks only; try it once with TalkBack on Android and
  VoiceOver on iPhone.
- **Load beyond a small shop's volume**, and backup restore (document says how; do one test restore).
- **The scheduler on the real host** (expiry, reconcile, retries every 5 min).

## 4. What the owner must supply or decide

**Credentials and accounts**

- [ ] Razorpay account with KYC approved; **test keys** for staging, then **live keys**; a webhook with its
      secret (see `docs/DEPLOYMENT.md`). Confirm RuPay cards and UPI are enabled.
- [ ] Domain name (e.g. ammimasmasala.in) and access to its DNS.
- [ ] Hosting (Vercel) and database (Neon, Mumbai) accounts, or let the developer create them.
- [ ] An email sending service (e.g. Zoho, Google Workspace, Resend) with a sender on the domain.
- [ ] Where alerts should go (email and/or a WhatsApp-adjacent channel such as Slack/Google Chat).
- [ ] Owner and kitchen staff names and emails for accounts.

**Content to check or provide** (everything below is sample data until the owner types `APPROVE`)

- [ ] **Real product photos** (current ones look AI-generated; see `docs/ASSETS.md`) and the logo.
- [ ] Prices, pack sizes, the 1 kg "+200 g free" offer, and stock counts.
- [ ] **Ingredients** for All-in-One Curry Masala (currently "not listed") and the others; **allergens**
      (only "Ghee contains milk" is set; everything else shows "Not yet confirmed").
- [ ] **FSSAI licence number** (must be displayed on a food business website) and GSTIN.
- [ ] **GST rates**: set to 5% inclusive for all items; ghee is 12% under some HSN codes. Confirm with
      an accountant, including GST on delivery fees.
- [ ] **Delivery fees**: the old site said "free shipping all over India"; the new site charges ₹40–₹120
      by zone with free delivery over ₹499 (₹1,499 for remote areas). Decide.
- [ ] Whether **fresh pastes** should ship India-wide (perishable) or be Chennai/pickup only.
- [ ] Full **pickup street address**, opening hours (sample: Mon–Fri 10–7, Sat 10–5, Sun closed),
      dispatch cut-off time, and holiday closures.
- [ ] Policy texts: shipping, cancellations & refunds, privacy (incl. how long customer data is kept),
      terms.
- [ ] Confirm the public phone/WhatsApp (+91 98437 57270) and email shown on the site (taken from the
      old site).

## 5. Launch steps once the above is in

1. Deploy staging, add test keys, run journeys 1–4 on Razorpay test mode (≈30 min).
2. Owner reviews staging on a phone and signs off content (*Settings → Launch approval → APPROVE*).
3. Switch production to live keys and the live webhook, place one real ₹ order with a RuPay card,
   refund it from the staff screen, confirm the receipt and refund emails arrived.
4. Submit the sitemap in Google Search Console and add the site to the Google Business Profile.
