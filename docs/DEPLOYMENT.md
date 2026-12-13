# Deployment, operations, rollback and backups

Recommended setup: **Vercel** (Mumbai region `bom1`) for the app and **Neon Postgres** (AWS
`ap-south-1`, Mumbai) for the database. Both have free tiers that fit a small shop, keep data in India,
and support instant rollback and point-in-time restore. Any Node 22 host with managed Postgres works the
same way (Render, Railway, AWS, a VPS with Docker).

## 1. One-time setup

1. **Repository.** Push this folder to a private GitHub repository. CI (`.github/workflows/ci.yml`)
   runs type check, lint, audit, 45 tests, the build and the six browser journeys on every push.
2. **Database.** Create a Neon project in `ap-south-1`. Create two branches: `production` and
   `staging`. Copy each **pooled** connection string (it ends in `-pooler…/neondb?sslmode=require`).
3. **Hosting.** Import the repository into Vercel. Set the Function region to Mumbai (`bom1`).
   Build command: `npm run build`. Add a **Staging** environment (Vercel Preview) and **Production**.
4. **Environment variables** (Vercel → Project → Settings → Environment Variables). See
   `.env.example` for the full list with comments. Required in production:

   | Variable | Value |
   | --- | --- |
   | `APP_URL` | `https://your-domain.in` (no trailing slash) |
   | `APP_ENV` | `production` (staging: `staging`) |
   | `DATABASE_URL` | Neon pooled URL for that environment |
   | `PAYMENT_PROVIDER` | `razorpay` |
   | `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Test keys (`rzp_test_…`) on staging, live keys (`rzp_live_…`) on production |
   | `RAZORPAY_WEBHOOK_SECRET` | The secret you type when creating the webhook (step 6) |
   | `DATA_ENCRYPTION_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` — different per environment, store a copy in a password manager (losing it means staff re-enrol MFA and old tracking links stop working) |
   | `CRON_SECRET` | 32+ random characters |
   | `EMAIL_TRANSPORT` / `SMTP_URL` / `EMAIL_FROM` | `smtp`, your provider's SMTP URL, and a sender on your own domain |
   | `ALERT_EMAIL` and/or `ALERT_WEBHOOK_URL` | Where operational alerts go |

   With `APP_ENV=production` the app **refuses to start** if any of these is missing, if the local test
   gateway is selected, or if `APP_URL` isn't https.
5. **Migrate and seed** (from your laptop, once per database):
   ```bash
   DATABASE_URL="<neon direct (non-pooled) URL>" npx prisma migrate deploy
   DATABASE_URL="<…>" APP_ENV=production npm run db:seed      # sample menu; no dev accounts in production
   DATABASE_URL="<…>" npm run staff:create -- --email owner@your-domain.in --name "Owner name" --role OWNER
   ```
   The seed is safe to re-run: it never overwrites prices or text the owner has edited
   (`SEED_OVERWRITE=1` forces it).
6. **Razorpay** (Dashboard, test mode first, then repeat in live mode):
   - *Account & Settings → API Keys* → generate keys → put them in the env vars above.
   - *Account & Settings → Webhooks → Add* → URL `https://your-domain.in/api/webhooks/razorpay`,
     a strong secret, events **payment.captured, payment.failed, payment.authorized, order.paid**. (Refund
     results are checked by the app through the API, so refund events aren't needed.)
   - *Account & Settings → Payment capture* → **Automatic capture** (the app also captures authorized
     payments itself as a fallback).
   - *Payment methods*: confirm **RuPay debit/credit cards** and **UPI** (RuPay credit cards on UPI) are
     enabled. They are on by default for Indian accounts; nothing in the code restricts methods.
   - Live mode needs Razorpay KYC to be approved and the website URL, policies (refunds, shipping,
     terms, privacy, contact) to be live — Razorpay reviews these pages.
7. **Scheduler** — `/api/cron/tick` must be called every 5 minutes with
   `Authorization: Bearer $CRON_SECRET`. It expires unpaid reservations, reconciles payments a webhook
   missed, retries emails and refunds, and raises alerts. Pick one:
   - **Vercel Schedules / Cron Jobs** (Pro plan; Hobby only allows daily, which is too slow): schedule
     `*/5 * * * *` for path `/api/cron/tick`. Vercel sends the `CRON_SECRET` header automatically.
   - **GitHub Actions**: `.github/workflows/scheduler.yml` is included. Add repository secrets `APP_URL`
     and `CRON_SECRET`. GitHub can delay scheduled runs by a few minutes; acceptable for this shop.
   - **cron-job.org** or any uptime/cron service with a custom header.
   The endpoint is idempotent, so two schedulers overlapping is harmless.
8. **Domain + HTTPS**: add the domain in Vercel → Domains; Vercel issues the certificate. HSTS is sent
   by the app. Set up SPF + DKIM (+ DMARC) for the email sender domain with your SMTP provider so
   receipts don't land in spam.
9. **Approve content**: the owner signs in → *Settings* → reviews prices, hours, delivery fees,
   allergens and policies → types `APPROVE`. Until then, production shows the site but **will not take
   orders**, and opening hours are left out of search-engine data.

## 2. Releasing a change

1. Push to a branch → CI runs → Vercel builds a preview using the **staging** env vars (Razorpay test
   mode, staging database). Click through it.
2. If the change includes a migration, apply it to staging first:
   `DATABASE_URL=<staging direct URL> npx prisma migrate deploy`.
3. Run `prisma migrate deploy` against the production database (direct, non-pooled URL), then merge to
   `main` so Vercel deploys the new code onto the already-migrated schema.
4. Watch *Staff → Alerts* and the host's logs for 15 minutes.

**Migration rule:** keep migrations *additive* (add columns/tables, backfill, then remove old ones in
a later release). That way the previous app version keeps working against the new schema, which is what
makes instant rollback safe.

## 3. Rolling back

- **App:** Vercel → Deployments → pick the last good deployment → **Instant Rollback** (seconds). On
  other hosts, redeploy the previous Git tag.
- **Database:** don't run `migrate reset` in production. If a migration itself was wrong, write a new
  forward migration that undoes it. If data was damaged, restore (section 4) into a **new** Neon branch,
  check it, then point `DATABASE_URL` at it.
- **Payments in flight during a rollback** are safe: orders, reservations and webhooks are stored in the
  database, the webhook handler is idempotent, and the 5-minute reconcile job picks up anything missed.

## 4. Backups and restore

- **Point-in-time restore (primary):** Neon keeps history for 7 days on the free plan (longer on paid).
  Neon console → Branches → *Restore* → choose a timestamp → restore into a new branch → verify →
  switch `DATABASE_URL`. Test this once before launch and note how long it took.
- **Nightly logical backup (secondary, off-site):**
  ```bash
  pg_dump "$DIRECT_DATABASE_URL" --format=custom --no-owner --file="ammima-$(date +%F).dump"
  ```
  Keep 30 days in a private, encrypted location (Google Drive, S3 with SSE). The dump contains customer
  names, phone numbers and addresses — treat it as personal data.
- **Restore a dump:**
  ```bash
  createdb ammima_restore    # or create an empty Neon branch
  pg_restore --no-owner --dbname="$RESTORE_URL" "ammima-2026-12-01.dump"
  DATABASE_URL="$RESTORE_URL" npx prisma migrate status    # should say "Database schema is up to date"
  ```
- **Also back up:** the environment variables (especially `DATA_ENCRYPTION_KEY`), Razorpay webhook
  secret, and the original product photos in `assets/source/`.

## 5. Alerts and monitoring

Alerts are stored in the database (shown on *Staff → Alerts* with a badge in the staff header) and sent
to `ALERT_EMAIL` and `ALERT_WEBHOOK_URL` (Slack/Discord/Google Chat incoming webhook). Each alert is
de-duplicated so the same problem doesn't page repeatedly.

| Alert | Raised when | What to do |
| --- | --- | --- |
| `PAYMENT_PROCESSING_FAILED` | A webhook or the reconcile job couldn't process a payment | Check the order in Razorpay; the reconcile job retries every 5 min |
| `PAYMENT_MISMATCH` | Amount, currency or order reference from Razorpay doesn't match our order | The order is **not** sent to the kitchen. Investigate in Razorpay, refund if needed |
| `WEBHOOK_SIGNATURE_INVALID` | A webhook arrived with a bad signature | Check `RAZORPAY_WEBHOOK_SECRET`; repeated alerts may mean someone is probing the endpoint |
| `PAID_ORDER_NOT_ACCEPTED` | A paid order waited 30 min (during opening hours) without staff accepting it | Open the staff orders board |
| `CAPTURED_BUT_NOT_RELEASED` / `DUPLICATE_PAYMENT` | Money was taken but the order couldn't be released, or a customer paid twice | Refund the extra payment from Razorpay |
| `REFUND_REQUIRED` / `REFUND_FAILED` | An automatic refund (e.g. item sold out before payment confirmed) didn't go through | Retry from Razorpay dashboard; the job retries every 5 min |
| `EMAIL_FAILED` | A receipt/update email failed 8 times over ~2 hours | Check SMTP settings; call the customer if needed |

Also recommended: an uptime monitor (UptimeRobot, Better Stack — free) on `/` and on
`/api/cron/tick` *not* returning 401 for your secret, so you notice if the scheduler or the site stops.

Logs never contain card data, tokens, tracking links, emails, phone numbers or addresses — they are
redacted in `src/lib/log.ts`.
