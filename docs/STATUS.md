# Status after the December 2026 storefront pass

*13 Dec 2026. Read this first. It says what works, what is simulated, what is not built, and what the
owner and operator still need to decide or supply. Nothing here is live: the site has never been
published, and no payment, courier or messaging account is connected.*

## 1. Starting point and what was missing

The brief refers to files that are **not in the supplied archive** (`ammimas-masala-source.tar.gz`, built
30 Nov 2026): `START-HERE.md`, `handover/OPERATIONS.md`, `lib/menu-source.json`, `lib/homepage.json`,
`lib/store-policy.json`, `lib/admin-policy.json`, `lib/assistant-policy.json`, `lib/marketing-policy.json`,
`lib/operations-policy.json`, `lib/policy-drafts.json`, `lib/launch.json`, the SQLite/D1 "private hosted
test" with three personas, and the original menus. They were not recovered and nothing here pretends to
be them. The work below starts from the archive that does exist (Next.js + PostgreSQL) and from the
product table in the brief. If a newer archive exists, send it and the owner-approved values in it win.

Before any change the archive was restored as its README says and its 45 automated tests passed.

## 2. What changed in this pass

| Area | Change |
| --- | --- |
| Catalogue | `data/catalogue.json` holds the 7 products × 500 g / 1 kg from the brief, in integer paise, with stable ids. Curry Leaf Idli Podi added. Old 250 g packs, "+200 g free" bonus, chilli grind option and the invented ₹60 gift box are retired (deactivated, never deleted, so old orders still resolve). `npm run catalogue:apply` imports it into any database and reports price differences instead of overwriting staff edits (`--prices` to overwrite). |
| Claims | Removed "FSSAI certified", "100% natural", "no preservatives", "organic & pure" badge, "small batch", "+200 g free" offer, "prices include GST", guessed ingredient lists. Product copy is now plain and factual. "Organic" stays only in the product name the owner gave, and is listed below as a claim to verify. |
| Shipping | Free shipping disabled in every zone. Zone fees (₹40 Chennai, ₹60 TN, ₹80 rest of India, ₹150 remote) are **samples** until courier quotes are connected. |
| Design | Cormorant display + DM Sans interface (self-hosted, OFL), warm ivory, curry leaf green actions, brass hairlines. Hero leads with "Home tastes like a second helping." and a breakfast plate with two real buttons (Ghee, Podi) that jump to a pack picker; both items keep their own prices. Catalogue shown as a printed-menu list with 500 g and 1 kg columns. One load animation, off under reduced motion. Bottom-right space reserved for the future Ammima AI launcher (`--launcher-clearance`). |
| New pages | Search, wishlist (on this device), FAQ (only answers the site actually does), Gifting & wholesale with a quote-request form. |
| Product page | "From the label" panel (ingredients, nutrition, shelf life, storage) that says "awaiting the approved label" until real values are imported; PIN check; pairings; save for later; "tell me when it's back" on sold-out packs. |
| Staff | New Enquiries screen (gift, corporate, wholesale, restock requests) with audited "mark handled". |
| Database | Migration `20261213004817_label_fields_and_enquiries`: `Product.nutrition/shelfLife/storage`, `Enquiry` table with a check that every enquiry has a phone or email. |
| Policies | Drafts brought in line with the brief: cancel until dispatch, manual review of damage/spoilage with evidence, no automatic refunds. Still drafts. |

## 3. Feature status

**Working and tested here:** catalogue and server-side pricing; ghee + podi pair; bag; guest checkout
(delivery or Chennai pickup); stock reservation and the last-jar race; duplicate/racing payment events;
private tracking link; receipt email (written to file); staff sign-in with TOTP MFA, owner/kitchen roles,
audit log; order board, accept/advance/cancel-and-refund; sold-out per pack; search; wishlist;
enquiries and restock requests; PIN check against the zone table.

**Simulated:** payments run against the built-in Razorpay-compatible test gateway, not Razorpay's own test
mode. Emails are written to `.mail/`, not sent.

**Configured in code but never connected:** Razorpay Orders/Checkout/webhooks (needs test keys).

**Not built yet** (the brief's later phases): mobile OTP accounts, order history, saved addresses,
reorder, invoice PDF, coupons, COD with OTP; Shiprocket rate comparison, courier booking and tracking
history; the separate CRM database and sync/reconciliation; production queue, batch and expiry, cost and
settlement records; Excel/PDF reports and dashboard; WhatsApp/SMS notifications and the 24-hour consented
cart reminder; Ammima AI (multi-provider, multilingual) and the internal AI analyses; subscriptions and
recurring mandates; wholesale price lists per account; combos, hampers and gift wrap pricing; photo/video
reviews; photo upload for damage claims; GA4, Search Console, Meta Pixel and CAPI, Google Ads, Clarity,
Merchant Center and the consent banner; point-in-time recovery plus independent encrypted backups across
two databases. No bestseller or review section is shown because there are no real records.

## 4. Verification (13 Dec 2026, this environment)

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Clean |
| `npm test` (unit + integration, throwaway Postgres 16) | 53/53 pass |
| 14 pack prices against the brief's table, in the database and in `data/catalogue.json` | Pass |
| 500 g ghee + 500 g podi = ₹850; 1 kg ghee + 500 g podi = ₹1,250 (server pricing, quote API and checkout; no shipping or discount) | Pass |
| No zone has free shipping or a zero fee; no label facts stored | Pass |
| `npm run test:e2e` (Chromium, Pixel 7 and 320 px, fresh database) | 9/9 pass, including the new search/wishlist/wholesale journey |
| Upgrade of a 30 Nov database with `catalogue:apply` | Podi added, 250 g packs retired, old prices reported and kept until `--prices` |
| Screenshots (mobile 390 px, desktop 1366 px) | `screens/` in the project folder |

Not tested: real Razorpay test mode, any courier, OTP, WhatsApp/SMS, AI, analytics, backups/restore of
a hosted database (none exist).

## 5. Owner and operator decisions needed (all together)

1. **Newer archive.** Is there a later build with `START-HERE.md` and the `lib/*.json` policy files? If so, send it.
2. **Brand assets** (none supplied): the illustrated Ammima emblem (SVG), the menu-inspired portrait (with likeness approval), the headset character for Ammima AI, the warm breakfast photograph, the original menus, and a photo of each real pack with a readable label. Slots are in `src/lib/brand.ts`; the hero currently uses an original drawn plate.
3. **Label records**, from the seller's approved labels: ingredients, nutrition, shelf life, storage, allergens, FSSAI licence number, GST number and GST rate per product, and whether prices include GST.
4. **Claims to verify:** "Organic" (needs certificate), "Signature" naming is fine but confirm.
5. **Gift wrap price** (hidden until set) and whether the message card stays free.
6. **Delivery:** Shiprocket account; which couriers accept ghee (can liquefy) and each paste; packed weight and box size per pack; handling limits; COD yes/no; free-shipping threshold (currently off).
7. **Payments:** Razorpay test keys, then the seller and settlement details verified separately from website admin.
8. **Accounts:** the operator's and the business owner's emails for separate staff logins; confirm sensitive permissions (refunds, prices, staff management are owner-only today).
9. **Messaging and AI:** WhatsApp Business and SMS sender accounts; AI providers within ₹1,000–₹2,500 a month.
10. **Family story copy** in the family's own words; the site only says "Ammima means grandmother".
11. **The seven policy drafts** with approved terms (four exist here as drafts).
12. **Hosting and domain:** nothing has been provisioned or registered. Recommendation remains an India-region host and database (for example Mumbai), within ₹1,000–₹2,500 a month, to be confirmed before anything paid starts.

## 6. Configuration names

See `.env.example` (names only; never commit values). Unchanged in this pass.

## 7. Recovery and rollback

Unchanged from `docs/DEPLOYMENT.md`. The new migration only adds nullable columns and a new table, so
rolling the code back leaves the database usable. `catalogue:apply` never deletes rows.
