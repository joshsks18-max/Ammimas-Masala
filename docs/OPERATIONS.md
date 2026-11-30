# Operations: deploy, roll back, back up, monitor

## 1. Recommended production setup

| Piece | Recommendation | Notes |
|---|---|---|
| App hosting | **Vercel** (Pro, for per-minute cron) or any Node 22 host (Render, Railway, a VPS with `next start`) | The previous site lived on Netlify; Netlify also works (Next.js runtime + a scheduled function calling the sweep) |
| Database | Managed PostgreSQL with point-in-time recovery: **Neon**, Supabase, AWS RDS or Google Cloud SQL — choose an **India region (Mumbai, `ap-south-1`)** to keep data in India and latency low | Use the pooled connection string on serverless hosts; set `DATABASE_SSL=require` |
| Payments | **Razorpay** (RuPay, UPI, cards, netbanking) | Needs KYC-approved account for live mode |
| Email | **Resend** with a verified sending domain (SPF + DKIM) | Any provider can be swapped in `src/lib/notify.ts` |
| Uptime | Better Stack / UptimeRobot on `GET /api/health` every 1 min | Non-200 = page the owner |

## 2. First deployment

1. **Database** — create the database, then from your machine (or CI):
   ```bash
   DATABASE_URL=… npm run db:migrate
   DATABASE_URL=… SEED_OWNER_EMAIL=… SEED_OWNER_PASSWORD=… SEED_KITCHEN_EMAIL=… SEED_KITCHEN_PASSWORD=… npm run db:seed
   ```
2. **Secrets** — set every variable from `.env.example` in the host's encrypted environment settings. Generate secrets with `openssl rand -base64 32`. Keep `SITE_MODE=staging` until the launch checklist is complete.
3. **Razorpay (test mode first)**
   - Dashboard → *Account & Settings → API Keys* → generate **Test** keys → `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `PAYMENT_PROVIDER=razorpay`.
   - Dashboard → *Webhooks* → add `https://YOUR_DOMAIN/api/payments/webhook`, choose a secret (→ `PAYMENT_WEBHOOK_SECRET`), events **payment.captured, payment.failed, order.paid**.
   - *Payment methods*: confirm Cards (incl. RuPay), UPI and Netbanking are enabled; set **automatic capture** on.
   - Run the six journeys in `docs/LAUNCH_REPORT.md` with Razorpay's test cards/UPI IDs.
4. **Scheduler** — call the sweep every 1–2 minutes:
   ```
   GET https://YOUR_DOMAIN/api/cron/sweep
   Authorization: Bearer $CRON_SECRET
   ```
   Vercel: a cron job / schedule on the Pro plan. Netlify: a scheduled function that `fetch`es the URL. Any host: cron-job.org or Better Stack heartbeat. On a single long-running Node server you may instead set `ENABLE_INPROCESS_SWEEP=1`.
5. **Domain** — point the domain at the host, enforce HTTPS (HSTS is already sent), set `APP_URL=https://your-domain.in`, verify the email domain in Resend and set `EMAIL_FROM`.
6. **Go live** — after owner approval of prices/hours/policies (see launch report): switch to Razorpay **live** keys + live webhook secret, set `SITE_MODE=live` (the app refuses to start checkout with test keys or the mock gateway in live mode), redeploy, place one real low-value order and refund it.

## 3. Deploying changes & migrations

- Every change goes through a pull request; CI should run `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run scan:secrets`, `npm run audit:deps`.
- Database changes: edit `src/db/schema.ts` → `npm run db:generate` → commit the SQL in `drizzle/`. Apply with `npm run db:migrate` **before** deploying code that needs it. Write migrations to be backwards-compatible (add columns nullable/with defaults; drop in a later release) so the previous build keeps working during and after rollout.

## 4. Rollback

1. **App:** redeploy the previous build (Vercel: *Deployments → previous → Promote to Production / Instant Rollback*; Netlify: *Deploys → Publish deploy*; self-hosted: `git checkout <tag> && npm ci && npm run build && restart`).
2. **Database:** migrations are additive, so the previous build runs against the newer schema — no DB rollback is normally needed. If a migration itself is faulty, restore to a point in time just before it (provider PITR) **into a new branch/database**, verify, then switch `DATABASE_URL`.
3. **Payments during an incident:** in the dashboard, *Owner settings → Pause all ordering* stops new checkouts immediately while customers can still browse and track. Webhooks continue to be accepted; the sweep reconciles anything missed once you resume.
4. After rollback, check `/api/health`, the dashboard alert bar, and Razorpay *Payments* for captured payments without an order (the sweep raises `payment_unmatched` alerts for these).

## 5. Backups & restore

- **Primary:** provider point-in-time recovery (enable ≥ 7 days; Neon/Supabase/RDS all support this).
- **Secondary:** nightly logical dump, encrypted and stored off-site (e.g. a private bucket with lifecycle rules):
  ```bash
  DATABASE_URL=… scripts/backup.sh                          # → backups/ammimas-YYYYmmdd-HHMMSS.dump
  ```
- **Restore** (always into an empty database first, then verify, then switch `DATABASE_URL`):
  ```bash
  createdb ammimas_restore
  DATABASE_URL=postgres://…/ammimas_restore scripts/backup.sh restore backups/ammimas-….dump
  ```
  The script prints order and product counts to compare with the source. This round-trip was tested on 30 Nov 2026 (7 orders / 6 products restored identically).
- Test a restore every quarter. Personal data in backups is subject to the same deletion requests as the live database.

## 6. Monitoring & alerts

Alerts are stored in the `alerts` table, shown as a banner on the staff dashboard, emailed to `ALERT_EMAIL`, and POSTed to `ALERT_WEBHOOK_URL` (Slack/Discord/Google Chat compatible `{"text": …}`). Alert messages contain order references only — no customer personal data.

| Alert kind | Severity | Raised when |
|---|---|---|
| `paid_order_not_acknowledged` | critical | A paid order has not been accepted by the kitchen within `kitchenAckMinutes` (20). Auto-resolves when accepted. |
| `payment_processing_failed` | critical | A verified webhook could not be processed (the provider will retry; the sweep also reconciles). |
| `payment_amount_mismatch` | critical | Captured amount/currency differs from the order — order held, refund attempted. |
| `payment_unmatched` | critical | A captured payment doesn't match any order. |
| `refund_failed` | critical | An automatic refund failed — refund manually in Razorpay. |
| `sweep_failed` | critical | Background reconciliation threw an error. |
| `webhook_signature_invalid` | warning | A webhook failed signature verification (check the secret; possible probing). |
| `email_failed` | warning | A receipt/status email failed 8 times (≈ 2 h of retries) — phone the customer. |
| `refund_*`, `customer_reported_problem` | warning | Informational. |

`GET /api/health` returns **503** when the DB is unreachable, a critical alert is open, a paid order has been unacknowledged for > 30 min, or the sweep hasn't run for 10 min. Point your uptime monitor at it.

Logs are structured JSON and pass through a redactor (`src/lib/log.ts`): no names, emails, phones, addresses, tokens or request bodies. Tracking tokens live in the URL fragment and never reach server logs.
