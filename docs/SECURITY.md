# Security review (OWASP ASVS 4.0.3, Level 2 — applicable controls)

Reviewed 30 Nov 2026 against the code in this repository. "✅" = implemented and covered by an automated test where noted; "⚠️" = partially met / accepted risk (see §3).

## 1. Controls

| ASVS area | Control | Status | Where / evidence |
|---|---|---|---|
| V1 Architecture | Trust boundaries: browser sends IDs only; all prices, taxes, fees, availability computed server-side | ✅ | `src/lib/pricing.ts`, `orders.ts`; integration test "rejects a total the customer didn't see" |
| V2 Authentication | Staff passwords hashed with scrypt (N=2¹⁵), constant-time compare, dummy hash for unknown users | ✅ | `src/lib/crypto.ts`, `auth.ts` |
| V2.8 | **Mandatory TOTP MFA** for every staff account (RFC 6238, ±1 step, replay of a used step rejected), secrets AES-256-GCM encrypted at rest | ✅ | `totp.ts`, `auth.ts`; RFC test vectors in `tests/unit/security.test.ts`; E2E enrolment in `staff.setup.ts` |
| V2.2 | Account lockout (5 failures → 15 min), rate limits on login (8/15 min per IP+email, 30/15 min per IP) and MFA (10/15 min) | ✅ | `api/staff/auth/route.ts`, `ratelimit.ts` |
| V3 Sessions | 256-bit random tokens, only SHA-256 stored; HttpOnly, SameSite=Strict, Secure, `__Host-` prefix in production; 12 h absolute / 2 h idle; rotated at login and after MFA; deleted on logout, deactivation or 2FA reset | ✅ | `auth.ts` |
| V4 Access control | Server-side `requireStaff(roles)` on every staff page and API; OWNER-only: cancel/refund, settings, staff admin, prices, stock. MFA-pending sessions get 401 | ✅ | E2E J5 (kitchen → 403 on 5 owner actions; guest → 401) |
| V4.2 | Customer order access only via unguessable HMAC tracking token (128-bit MAC, per-order nonce); failed lookups tightly rate-limited | ✅ | `tracking.ts`; integration "tracking tokens are unguessable"; E2E J5 forged token → 404 |
| V4.2.2 / V13 | CSRF: SameSite=Strict cookies **and** Origin check on every cookie-authenticated mutation | ✅ | `http.ts sameOrigin`; E2E J5 cross-origin POST → 403 |
| V5 Validation | Zod schemas on every API input (types, lengths, enums, Indian phone/PIN formats, `<>` rejected in free text); request-size limits | ✅ | `checkout-schema.ts`, route handlers; unit tests |
| V5.3 Output encoding | React escaping; JSON-LD escapes `<`; HTML emails escape all interpolated values | ✅ | `JsonLd.tsx`, `emails.ts` |
| V5.3.4 Injection | All DB access through Drizzle's parameterised queries; raw SQL uses tagged templates (parameterised) | ✅ | `src/lib/*` |
| V6 Cryptography | Node `crypto` only; AES-256-GCM, HMAC-SHA256, scrypt; secrets from env, validated at use | ✅ | `crypto.ts`, `env.ts` |
| V7 Logging | Structured logs through a redactor (emails, phones, tokens, names, addresses masked); no request bodies logged; audit log of staff actions | ✅ | `log.ts` + unit test; `audit_log` table |
| V8 Data protection | No card/UPI data handled (Razorpay hosted checkout); tracking token kept in URL **fragment** so it never reaches server/CDN logs, analytics or Referer; private pages `no-store`, `noindex`, `Referrer-Policy: no-referrer`; no third-party analytics | ✅ | `proxy.ts`, `tracking.ts` |
| V9 Communications | HSTS (2 y, preload), `upgrade-insecure-requests`; DB TLS via `DATABASE_SSL=require` | ✅ (TLS termination by host) | `next.config.ts` |
| V10 Malicious code | Dependency audit and secret scan scripts | ✅ | see §2 |
| V11 Business logic | Idempotency keys on checkout; atomic stock reservation (`UPDATE … WHERE stock >= n`) + DB `CHECK (stock >= 0)`; one kitchen release per order (row lock + state transition); one receipt (unique dedupe key); duplicate payments auto-refunded; late payments for sold-out stock auto-refunded | ✅ | 12 integration tests + E2E J2/J4 |
| V12 Files | No file uploads | n/a | |
| V13 API | Webhook HMAC over raw body, constant-time compare; dedupe by event id; amount + currency + order reference verified against DB before release; mock gateway refused in live mode | ✅ | `api/payments/webhook`, `orders.ts confirmPayment`; integration "amount mismatch" |
| V14 Config | CSP with per-request nonce + `strict-dynamic`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, Permissions-Policy; `X-Powered-By` removed; generic error responses | ✅ / ⚠️ style-src | `proxy.ts`, `next.config.ts` |

## 2. Scan results (30 Nov 2026)

| Scan | Result |
|---|---|
| `npm audit --omit=dev` (production dependencies) | **0 vulnerabilities** |
| `npm audit` (including dev tooling) | 4 **moderate** — all `esbuild ≤ 0.24.2` pulled in by `drizzle-kit` (dev-server request issue). Dev-only, never deployed. **Accepted**; re-check when drizzle-kit updates. |
| `npm run scan:secrets` (custom regex scanner over tracked files) | 129 files, **no secrets found** |
| ESLint (next + react-hooks) | 0 errors; 8 warnings, all intentional full-page navigations after payment/sign-in |
| axe-core WCAG 2.2 AA on 9 pages | 0 violations |

Recommended in CI additionally: GitHub secret scanning / gitleaks, Dependabot, and the platform's WAF/bot protection.

## 3. Unresolved / accepted risks

| # | Risk | Mitigation / next step |
|---|---|---|
| R1 | CSP `style-src 'unsafe-inline'` (needed by Razorpay Checkout and React style attributes) | Scripts remain nonce-locked; style injection impact is low. Revisit if Razorpay supports nonces. |
| R2 | No backup codes for staff MFA | Owner can reset 2FA in the dashboard; terminal `npm run staff -- reset-mfa`. Keep two OWNER accounts. |
| R3 | Tracking links don't expire; anyone holding the link sees first name, items, totals, destination city + PIN (not street address or phone) | By design for guest tracking. Rotating an order's `tracking_nonce` revokes its link. |
| R4 | Rate limits are per-IP fixed windows in Postgres; no CAPTCHA / bot detection on checkout | Razorpay's own fraud checks apply to payments; enable the host's WAF/bot rules before launch. |
| R5 | Not independently penetration-tested | Commission a short external test before significant volume. |
| R6 | No automated personal-data retention/deletion | Owner to set a retention period (e.g. delete addresses after 2 years); deletion is currently a manual SQL task. |
| R7 | Mock gateway code is present in the build | Hard-disabled when `SITE_MODE=live` (`env.ts`, route returns 404, page 404s). |
| R8 | Dev-only moderate `esbuild` advisory | See §2. |
