// Background safety nets, run by the cron endpoint every few minutes:
// expire stale reservations, reconcile payments the webhook may have missed,
// retry emails and refunds, and alert on paid orders the kitchen hasn't picked up.
import { db } from "../db";
import { log } from "../log";
import { raiseAlert } from "../alerts";
import { paymentProvider } from "../payments";
import { processOutbox } from "../notify/outbox";
import { pruneRateLimits } from "../ratelimit";
import { processProviderPayment, refundOrder } from "./payment";
import { hoursConfig } from "../store";
import { isOpenNow, type HoursConfig } from "../hours";

/** Release stock for unpaid orders whose reservation window lapsed. Nothing reaches the kitchen. */
export async function expireReservations(now = new Date()) {
  const stale = await db.order.findMany({
    where: { status: "PENDING_PAYMENT", reservationExpiresAt: { lt: now } },
    select: { id: true },
    take: 50,
  });
  let expired = 0;
  for (const { id } of stale) {
    const done = await db.$transaction(async (tx) => {
      const n = await tx.order.updateMany({
        where: { id, status: "PENDING_PAYMENT", reservationState: "RESERVED" },
        data: { status: "EXPIRED", reservationState: "RELEASED" },
      });
      if (!n.count) return false;
      const items = await tx.orderItem.findMany({ where: { orderId: id }, include: { variant: { select: { stockQty: true } } } });
      for (const i of items)
        if (i.variant.stockQty !== null)
          await tx.$executeRaw`UPDATE "ProductVariant" SET "stockQty" = "stockQty" + ${i.quantity} WHERE id = ${i.variantId}`;
      await tx.orderEvent.create({ data: { orderId: id, type: "EXPIRED", status: "EXPIRED", message: "Payment wasn't completed in time, so the items were released. Your cart is still saved.", source: "SYSTEM" } });
      return true;
    });
    if (done) expired++;
  }
  return expired;
}

/** Ask the provider about orders still waiting for confirmation (covers missed webhooks / closed tabs). */
export async function reconcilePayments(now = new Date()) {
  const candidates = await db.payment.findMany({
    where: {
      status: { in: ["CREATED", "PENDING", "FAILED", "AUTHORIZED"] },
      createdAt: { lt: new Date(now.getTime() - 60_000), gt: new Date(now.getTime() - 3 * 86400000) },
      order: { status: { in: ["PENDING_PAYMENT", "EXPIRED"] } },
    },
    take: 50,
  });
  const results: Record<string, number> = {};
  for (const pay of candidates) {
    try {
      const list = await paymentProvider().listOrderPayments(pay.providerOrderId);
      const best = list.find((x) => x.status === "captured") ?? list.find((x) => x.status === "authorized") ?? list.at(-1);
      if (!best) continue;
      const r = await processProviderPayment(best, "reconcile");
      results[r] = (results[r] ?? 0) + 1;
      if (r === "RELEASED") log.warn("reconcile released an order the webhook missed", { paymentId: best.id });
    } catch (e) {
      await raiseAlert("PAYMENT_PROCESSING_FAILED", `reconcile:${pay.id}:${now.toISOString().slice(0, 13)}`, `Reconciling provider order ${pay.providerOrderId} failed: ${String(e).slice(0, 160)}`, pay.orderId);
    }
  }
  return results;
}

/** Alert when a paid order hasn't been accepted by staff within the threshold — counted only while
 *  the shop is open (both now and `thresholdMin` ago), so overnight orders don't page anyone at 2 AM. */
export async function alertUnacceptedOrders(now = new Date(), thresholdMin = 30, cfg?: HoursConfig) {
  const hours = cfg ?? (await hoursConfig());
  if (!isOpenNow(hours, now) || !isOpenNow(hours, new Date(now.getTime() - thresholdMin * 60000))) return 0;
  const late = await db.order.findMany({
    where: { status: "PAID", paidAt: { lt: new Date(now.getTime() - thresholdMin * 60000) } },
    select: { id: true, ref: true, paidAt: true },
  });
  for (const o of late)
    await raiseAlert("PAID_ORDER_NOT_ACCEPTED", o.id, `Paid order ${o.ref} has waited more than ${thresholdMin} minutes without being accepted.`, o.id);
  return late.length;
}

export async function retryRefunds() {
  const pending = await db.order.findMany({ where: { status: { in: ["REFUND_PENDING", "CANCELLED"] } }, select: { id: true, ref: true } });
  for (const o of pending) {
    const ok = await refundOrder(o.id);
    if (!ok) await raiseAlert("REFUND_REQUIRED", o.id, `Order ${o.ref} needs a refund.`, o.id);
  }
  return pending.length;
}

export async function runMaintenance() {
  const reconciled = await reconcilePayments(); // first, so late captures are released, not expired
  const expired = await expireReservations();
  const emails = await processOutbox(50);
  const refunds = await retryRefunds();
  const lateOrders = await alertUnacceptedOrders();
  await pruneRateLimits();
  return { expired, reconciled, emails, refunds, lateOrders };
}
