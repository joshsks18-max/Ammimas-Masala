# Security review (OWASP ASVS 4.0.3, Level 2 where applicable)

Reviewed 30 Nov 2026 against the code in this repository. "✓" means implemented and covered by an
automated test or a direct check; "◐" means implemented with a documented limitation; "Owner/Host" means
it depends on configuration outside the code.

## Summary of scans

| Check | Result |
| --- | --- |
| `npm audit` (all dependencies, incl. dev) | **0 vulnerabilities** (zod pinned ≥ 4.6.7; Prisma's `deepmerge-ts`/`effect` overridden to patched versions; Lighthouse removed from dev deps and run via `npx` because it pulled a vulnerable OpenTelemetry chain) |
| Secret scan (`detect-secrets 1.5`, all files, excl. `node_modules`/build output) | **No real secrets.** Hits were test-only fixtures (`rzp_test_e2e`, `test_webhook_secret` in Playwright/Vitest configs), the placeholder `USER:PASSWORD` in `.env.example`, the local dev database URL in test scripts, and gitignored local files (`.env`, `tsconfig.tsbuildinfo`, e2e session files). |
| TypeScript strict + ESLint (incl. React Compiler rules) | Clean |
| Automated tests | 45 unit/integration + 6 browser journeys pass (see launch report) |

## V1 Architecture

- ✓ Prices, tax, delivery fees, stock and order totals are computed **only on the server**
  (`src/lib/pricing.ts`, `src/lib/orders/checkout.ts`). The browser sends variant/option ids and
  quantities; client-side totals are display only.
- ✓ Database CHECK constraints back up the application rules (positive prices, non-negative stock,
  total = subtotal + fee, INR only, quantity 1–20, one captured payment per order).
- ✓ Card data never touches this server: Razorpay hosted Checkout collects it (PCI scope SAQ-A).

## V2 Authentication (staff only — customers check out as guests)

- ✓ Passwords: argon2id (19 MiB, t=2), 12–128 chars, common-word block list (`src/lib/auth/password.ts`).
- ✓ **MFA required** for every staff account (TOTP, RFC 6238). Enrolment is forced at first sign-in; no
  staff action works on a password-only session (tested). Code replay blocked by storing the last
  accepted time-step. TOTP secrets are encrypted at rest (AES-256-GCM).
- ✓ Lockout: 5 failed passwords → 15 min; rate limits per IP (20/15 min), per email (8/15 min) and on
  MFA codes (6/5 min). Error messages don't reveal whether an email exists.
- ✓ First owner is created with a CLI that reads the password from a hidden prompt; dev accounts are
  only seeded outside production.
- ◐ No self-service password reset by email (deliberate: fewer attack paths). Owner resets staff in
  *Settings*; an owner lockout needs the developer CLI.

## V3 Sessions

- ✓ 256-bit random token, stored only as a SHA-256 hash; cookie `__Host-am_staff` on HTTPS, `HttpOnly`,
  `Secure`, `SameSite=Strict`, path `/`.
- ✓ Token rotated after MFA; 12 h absolute / 2 h idle timeout; sign-out, deactivation and reset delete
  all sessions server-side.

## V4 Access control

- ✓ Every server action and staff page calls `staffForAction(role?)` / `requireStaff()` which re-checks
  session, MFA and role on the server. Owner-only actions (prices, refunds, settings, team, approval)
  refuse kitchen staff (tested for every owner-only action).
- ✓ Customer order pages are reachable only with a 256-bit tracking token (hash stored; encrypted copy
  kept only to email the link). Guessing or enumerating order references gives nothing (tested).
- ✓ Least-privilege roles: OWNER and STAFF. The database user in production should own only this
  database (Neon default).

## V5 Validation, sanitisation and encoding

- ✓ All API and server-action inputs validated with zod (types, lengths, enums, PIN code format).
- ✓ All database access through Prisma (parameterised); the few raw queries use tagged templates
  (parameterised).
- ✓ React escapes output; email HTML is built with an explicit `escapeHtml`. No `dangerouslySetInnerHTML`
  except JSON-LD, which is serialised with `<` escaped.
- ✓ JSON bodies capped in size (`readJson`), same-origin check on all state-changing customer APIs.

## V6 Cryptography

- ✓ AES-256-GCM with random IV for MFA secrets and tracking tokens; key from `DATA_ENCRYPTION_KEY`
  (production refuses to start without a valid 32-byte key).
- ✓ Constant-time comparisons for webhook, checkout and cron signatures.

## V7 Errors and logging

- ✓ Structured logs with automatic redaction of emails, phone numbers, tokens, tracking links, addresses
  and payment signatures (`src/lib/log.ts`, unit-tested). No analytics scripts are included.
- ✓ Errors return generic messages; details go to logs / alerts only.
- ✓ Audit log of every staff change (who, what, when).

## V8 Data protection

- ✓ Checkout, payment, order tracking and staff pages send `noindex` + `Cache-Control: no-store` and
  `Referrer-Policy: no-referrer` (tracking page), so private links don't leak via referrers or caches.
- ✓ Customer data collected is the minimum for delivery (name, phone, email, address).
- Owner: decide a retention period (e.g. delete addresses of completed orders after 2 years) and state it
  in the privacy policy.

## V9 Communications

- ✓ HSTS (2 years, includeSubDomains), HTTPS-only `APP_URL` enforced in production.
- Host: TLS certificates (automatic on Vercel/Netlify).

## V10 Malicious code / dependencies

- ✓ Lockfile committed, `npm audit` in CI fails on high severity, dependency overrides documented in
  `package.json`.

## V11 Business logic

- ✓ Payment: webhook signature verified on raw body; amount, currency (INR) and our order reference
  (Razorpay `receipt`) checked against the stored order before anything is released; webhook inbox with
  unique event id; `SELECT … FOR UPDATE` so concurrent webhook + browser callback release the order
  **exactly once** (tested with duplicates and races).
- ✓ Stock: atomic conditional decrement at checkout; reservation expires after 20 min; late payment
  re-reserves or is refunded automatically, never sent to the kitchen (tested).
- ✓ Statuses only move forward through staff actions with optimistic concurrency; the system never
  advances an order on a timer (tested).
- ✓ Rate limits: checkout 15/10 min, quote 120/min, order refresh 30/min, customer contact 5/hour per IP.

## V12–V14 Files, API, configuration

- ✓ No user file uploads.
- ✓ Security headers: CSP (`default-src 'self'`, Razorpay origins only, `frame-ancestors 'none'`,
  `object-src 'none'`), `X-Content-Type-Options`, `Referrer-Policy`, restrictive `Permissions-Policy`.
- ✓ Cron endpoint requires a bearer secret; local test gateway endpoints return 404 in production.
- ✓ Production start-up refuses test/missing secrets, the mock gateway and non-HTTPS URLs.

## Unresolved / accepted risks

| Risk | Why accepted / mitigation | Owner of the decision |
| --- | --- | --- |
| CSP allows `'unsafe-inline'` scripts and styles | Next.js inline bootstrap scripts and Razorpay Checkout need it without a nonce setup. No user HTML is ever rendered. Move to nonce-based CSP later (needs dynamic rendering of every page, costing performance). | Developer |
| Rate limiting keys on `x-forwarded-for` | Correct on Vercel/Netlify, which overwrite the header. On a self-managed proxy, configure it to overwrite the header or limits can be bypassed. | Host |
| Rate limiter is in Postgres | Fine at this shop's volume; a large bot attack should be handled by the host firewall (Vercel Firewall / Cloudflare). | Host |
| No WAF/bot protection on checkout | Low-value target (no stored cards); rate limits + Razorpay's own fraud checks. Add Vercel BotID or Cloudflare Turnstile if abuse appears. | Owner |
| Staff can't reset their own password | Avoids email-based takeover; owner resets. | Owner |
| `DATA_ENCRYPTION_KEY` rotation not automated | Losing or rotating it forces staff MFA re-enrolment and breaks old tracking links. Keep it in a password manager. | Owner |
| Payment journeys were tested against the built-in Razorpay-compatible simulator, not Razorpay's sandbox | The sandbox was not reachable from the build environment and no keys were provided. Must be repeated with real test keys before launch (see launch report). | Owner + developer |
| Prisma 6 `package.json#prisma` config deprecation warning | Harmless until Prisma 7; migrate to `prisma.config.ts` when upgrading. | Developer |
