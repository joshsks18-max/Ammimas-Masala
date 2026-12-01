# Ammima's Masala — storefront, checkout and admin

A Next.js 16 e-commerce site for Ammima's Masala (Chennai, pan-India delivery): a scroll-driven 3D homepage, a fast product catalogue, cart and guest checkout with Razorpay, Shiprocket shipping, order tracking, reviews, and an admin dashboard where the owner manages prices, stock, offers, orders and content without touching code.

## Quick start (development)

```bash
npm install
cp .env.example .env.local        # set ADMIN_EMAIL and ADMIN_PASSWORD (10+ chars)
npm run dev                        # http://localhost:3000
```

With no `STORE_DATABASE_URL`, the app runs on an embedded Postgres (PGlite) stored in `./.data/`. The schema and the six products are created automatically on first request. **Prices and stock start empty on purpose:** sign in at `/admin` and set them under *Products & stock*. Until a pack has a price, the store shows "Price coming soon" and blocks adding it to the cart.

## Stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4 (tokens in `src/app/globals.css`) |
| 3D | three.js, React Three Fiber, drei; GSAP ScrollTrigger drives the homepage timeline |
| Motion | Framer Motion (cart drawer, parallax) |
| Database | Postgres: Supabase/Neon/any Postgres in production via `STORE_DATABASE_URL`, PGlite locally. Same SQL everywhere (`src/lib/schema.ts`). |
| Payments | Razorpay Orders API + Checkout.js, server-side signature and amount verification, signed webhooks |
| Shipping | Shiprocket: PIN serviceability, shipment creation, AWB tracking |

## How the important parts work

- **Pricing is server-side.** The browser only sends variant IDs and quantities. `src/lib/quote.ts` recomputes prices, stock, coupon, shipping and free grams for the cart, checkout and order creation.
- **1kg + 200g free.** Configured in *Settings > Offer* (qualifying pack size, free grams, badge text). Free grams = free per pack × number of qualifying packs, so 2 × 1kg gives 400g free. The free quantity is stored on each order line at ₹0 and shown to the packer in the admin order view.
- **Orders.** Each checkout attempt carries an idempotency key, so double-clicks and retries never create duplicate orders. COD orders reserve stock in the same transaction. Online orders take stock when Razorpay confirms payment, from the browser callback or the webhook, whichever arrives first; both paths are idempotent. If stock ran out during payment, the order is flagged *Needs attention* for a refund or restock.
- **Payment verification.** `/api/payments/razorpay/verify` checks the HMAC signature and also fetches the payment from Razorpay to confirm order ID, amount and status. The webhook checks `X-Razorpay-Signature`. Card details never touch this server.
- **Security.** scrypt password hashes; HMAC-signed, httpOnly session cookie (12h); owner/staff roles (staff can't change settings, team or delete coupons); every server action re-checks the session; zod validation on all inputs; database-backed rate limits on login, checkout, contact, reviews and tracking; honeypot and timing checks against form spam; security headers in `next.config.ts`.
- **3D and performance.** The homepage stage is lazy-loaded and picks particle counts and resolution by device (cores, memory, screen size), drops resolution if frames slow down, and stops rendering once you scroll past it. It falls back to static images when WebGL is unavailable, Data Saver is on, or *reduce motion* is set. Catalogue, cart and checkout ship no three.js.
- **Cinematic finish and sound.** Capable devices get refractive glass, gold-foil label materials, depth of field, bloom, film grain and a slow camera dolly (`src/components/three/CinematicFX.tsx`); lighter devices step down automatically, and `?quality=0|1|2` forces a tier for testing. Scroll sound (powder rustle, scene whooshes, the burst, glass clinks, ember crackle) is synthesised with the Web Audio API in `src/lib/sound.ts`: no audio files, off until the visitor turns it on with the homepage sound button, and the choice is remembered.
- **Analytics.** GA4 and Meta Pixel load only after cookie consent. Events: `view_item`, `add_to_cart`, `begin_checkout`, `purchase`.
- **SEO.** Per-page metadata and canonicals, Organization / Product / FAQ JSON-LD, `sitemap.xml`, `robots.txt`, a generated Open Graph image, and Search Console verification via env var.

## Deploying (Vercel + Supabase, recommended)

1. **Database.** Create a Supabase project and copy the *Transaction pooler* connection string into `STORE_DATABASE_URL`. Tables are created automatically on first request (`CREATE TABLE IF NOT EXISTS`) with Row Level Security enabled and no policies. The app connects as the table owner, so it isn't affected, but Supabase's public `anon`/`authenticated` roles and REST API can't read or write any row.
2. **Host.** Import the repo into Vercel and set every variable in `.env.example`, especially `SESSION_SECRET` (`openssl rand -hex 32`), `NEXT_PUBLIC_SITE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. After the first sign-in creates the owner account, remove `ADMIN_PASSWORD`.
3. **Razorpay.** Add your Key ID/Secret. Create a webhook to `https://<domain>/api/payments/razorpay/webhook` with events `payment.captured`, `order.paid` and `payment.failed`, and set `RAZORPAY_WEBHOOK_SECRET`. Enable UPI, cards and net banking in the Razorpay dashboard. Test with Razorpay **test keys** before switching to live keys.
4. **Shiprocket.** Create an API user, set `SHIPROCKET_EMAIL`/`PASSWORD`, then set your pickup PIN code in *Admin > Settings > Shipping*.
5. **Domain and Search Console.** Point the domain, set `NEXT_PUBLIC_GSC_VERIFICATION`, then submit `/sitemap.xml`.

Upload limits: product photos up to 4MB and GLB models up to 15MB, stored in the database and served from `/api/media/<id>` with immutable caching. On Vercel a request body is capped at 4.5MB, so keep GLB files under ~4MB (Draco/Meshopt-compress them with `npx gltf-transform optimize in.glb out.glb --compress draco --texture-compress webp`) or self-host.

Any Node host works (`npm run build && npm start`). Running without `STORE_DATABASE_URL` in production is only suitable for a single long-lived server with a persistent disk; on Vercel the app refuses to start without it.

**Why `STORE_DATABASE_URL` and not `DATABASE_URL`:** database integrations often inject `DATABASE_URL` into every project and branch. Using a dedicated name means the store can never connect to another app's database by accident, and on startup it also refuses any database that already holds another app's tables (Drizzle/Prisma migrations, or a differently shaped `products` table). With Neon from the Vercel Marketplace, connect the store's database with the environment-variable prefix `STORE_`.

**Preview demo database.** Set `STORE_DEMO_EPHEMERAL=1` on a preview branch, without `STORE_DATABASE_URL`, to run the embedded database in `/tmp` so the site can be reviewed before a real database is connected. Every server instance starts empty and loses its data when it is recycled, a notice says so on every page, and it is ignored in production and whenever `STORE_DATABASE_URL` is set.

`vercel.json` pins the build command to `next build`, so the store builds correctly even inside a Vercel project whose dashboard build command was set for a different app.

## Replacing the temporary renders

The jars on the site are **procedural 3D renders**: a faceted hexagonal glass jar with a gold lid and a black-and-gold label, set in a spice explosion in each product's colours. Product pages label them "Illustrative 3D render". The label always shows the product name exactly as stored in the admin. To replace them:

- **Photos.** *Admin > Products > Edit* > *Main product photo* and *Gallery*. Uploaded photos replace the render on cards, product pages and Open Graph.
- **3D model.** *Admin > Products > Edit* > *3D model* (GLB). The 360° viewer then shows your model instead of the procedural jar.
- **Re-rendering.** `public/renders/*.webp` (4:5 product images) and `public/mockups/*.webp` (transparent jars for the no-WebGL homepage) are rendered from the 3D scene. After changing a product name, label design or colours, run `npm run dev` and then `npm run mockups` (or `npm run mockups -- <slug>` for one product).

## Before going live: information and accounts still needed

The admin *Overview* shows a live checklist. The site **cannot take real orders** until these are supplied.

**From the brand (business information)**
- Selling price and MRP for all 18 pack sizes, and opening stock.
- FSSAI licence/registration number, GSTIN, and manufacturer/packer name and address (*Settings > Food labelling*).
- For each product: ingredients, nutrition per 100g, storage, shelf life and allergen statements, matching the printed label.
- **"Organic" claim:** the product name *Organic Turmeric Powder* is kept exactly as supplied. In India, selling a food as organic requires certification (Jaivik Bharat / NPOP or PGS-India) under FSSAI's organic food regulations. Confirm certification before launch; the site makes no organic claim beyond the product name.
- Shipping charge and any free-shipping threshold; whether COD is offered and its limit.
- Texts for the five policies (privacy, terms, shipping, cancellation, refund), ideally reviewed by a professional.
- Real product photography, and GLB models if you want the custom 360° viewer.
- Confirmation that +91 98437 57270 is on WhatsApp (the floating button can be switched off in Settings).
- Instagram post links to feature (*Settings > Website content*). The site uses Instagram's official embeds, loaded only when a visitor asks.
- Optional: About-page and homepage story text in the brand's own words. The default copy deliberately avoids founder names, history, years or certifications.

**Accounts and credentials**
- Razorpay merchant account with KYC complete: key ID, secret and webhook secret.
- Shiprocket account with a pickup address: API user email and password.
- Postgres database (e.g. Supabase) and a hosting account (e.g. Vercel).
- GA4 measurement ID, Meta Pixel ID and a Google Search Console property (optional).

**Not included in this build**
- Order confirmation emails or SMS. Customers get an order ID and the tracking page. Add a provider (e.g. Resend, MSG91) if you want automatic notifications.
- Refunds are issued from the Razorpay dashboard. Cancelling an order in the admin returns its stock but doesn't move money.

## Project layout

```
src/app/(site)/        storefront pages (home, products, cart, checkout, order, track, about, contact, policies)
src/app/admin/         admin login, dashboard pages and server actions (actions.ts)
src/app/api/           quote, checkout, Razorpay verify/webhook, pincode, reviews, contact, newsletter, track, media
src/components/three/  procedural jar, ingredients, particles, homepage scene, 360° viewer
src/components/home/   homepage acts, India map, kolam, Instagram
src/lib/               db (pg/PGlite), schema + seed, pricing, quote, orders, auth, Razorpay, Shiprocket, settings
```

## Scripts

- `npm run dev`: development server
- `npm run build && npm start`: production build and server
- `npm run lint`: ESLint
- `npm run mockups`: re-render `public/mockups/*.webp` from the 3D mockup (needs the dev server running)
