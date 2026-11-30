import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { verifyWebhookSignature, type WebhookEvent } from "@/lib/payments/webhook";
import { confirmPayment, recordPaymentFailure } from "@/lib/orders";
import { raiseAlert } from "@/lib/alerts";
import { json } from "@/lib/http";
import { log } from "@/lib/log";
import { env } from "@/lib/env";
import { sha256 } from "@/lib/crypto";

export const dynamic = "force-dynamic";

/**
 * Payment provider webhook (Razorpay format). Configure in Razorpay Dashboard → Webhooks with events
 * payment.captured, payment.failed, order.paid. Steps:
 *  1. Verify the HMAC signature over the exact raw body — reject otherwise.
 *  2. Deduplicate by event id (X-Razorpay-Event-Id) — repeated deliveries are acknowledged and ignored.
 *  3. Confirm amount/currency/order reference against our records, then release exactly once.
 * Responds 2xx only after the work is committed, so the provider retries on failure.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "too large" }, 413);
  const provider = env.paymentProvider();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    log.warn("webhook signature invalid");
    await raiseAlert({ kind: "webhook_signature_invalid", severity: "warning", dedupeKey: `badsig:${new Date().toISOString().slice(0, 13)}`,
      message: "A payment webhook with an invalid signature was rejected. If this repeats, check PAYMENT_WEBHOOK_SECRET matches the provider dashboard." });
    return json({ error: "invalid signature" }, 401);
  }
  let evt: WebhookEvent;
  try { evt = JSON.parse(raw); } catch { return json({ error: "bad json" }, 400); }
  const eventId = req.headers.get("x-razorpay-event-id") ?? `body:${sha256(raw)}`;
  const pay = evt.payload?.payment?.entity;

  const inserted = await db.insert(schema.paymentEvents).values({
    provider, eventId: eventId.slice(0, 100), type: String(evt.event).slice(0, 60),
    providerOrderId: pay?.order_id ?? evt.payload?.order?.entity?.id ?? null, providerPaymentId: pay?.id ?? null, amountPaise: pay?.amount ?? null,
  }).onConflictDoNothing().returning({ id: schema.paymentEvents.id });
  if (!inserted.length) {
    const [prev] = await db.select().from(schema.paymentEvents).where(and(eq(schema.paymentEvents.provider, provider), eq(schema.paymentEvents.eventId, eventId.slice(0, 100))));
    if (prev?.outcome) return json({ ok: true, duplicate: true });
    // Previous delivery was recorded but didn't finish processing; fall through and process again (idempotent).
  }
  const eventRow = inserted[0]?.id;

  let outcome = "ignored";
  try {
    if (pay && (evt.event === "payment.captured" || evt.event === "order.paid")) {
      outcome = await confirmPayment({
        id: pay.id, orderId: pay.order_id, status: "captured", amountPaise: pay.amount, currency: pay.currency, method: pay.method ?? null,
      }, "webhook");
    } else if (pay && evt.event === "payment.failed") {
      await recordPaymentFailure({
        id: pay.id, orderId: pay.order_id, status: "failed", amountPaise: pay.amount, currency: pay.currency, method: pay.method ?? null,
        errorCode: pay.error_code, errorDescription: pay.error_description,
      }, "webhook");
      outcome = "failure_recorded";
    }
  } catch (e) {
    log.error("webhook processing failed", { event: evt.event, err: String((e as Error).message) });
    await raiseAlert({ kind: "payment_processing_failed", severity: "critical", dedupeKey: `wh_fail:${eventId}`,
      message: `Processing payment event ${evt.event} failed. The provider will retry; the sweep will also reconcile. Check logs if this persists.` });
    return json({ error: "processing failed" }, 500);
  }
  if (eventRow) await db.update(schema.paymentEvents).set({ outcome }).where(eq(schema.paymentEvents.id, eventRow));
  else await db.update(schema.paymentEvents).set({ outcome }).where(and(eq(schema.paymentEvents.provider, provider), eq(schema.paymentEvents.eventId, eventId.slice(0, 100))));
  return json({ ok: true, outcome });
}
