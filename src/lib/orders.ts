import "server-only";
import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { loadCatalog, loadClosures, loadSettings } from "./catalog";
import { priceCart, type Quote, type LineIssue } from "./pricing";
import { isValidPickupSlot, quoteDelivery, storeStatus, pickupSlots } from "./fulfillment";
import type { CheckoutInput } from "./checkout-schema";
import { randomToken, sha256 } from "./crypto";
import { env } from "./env";
import { log } from "./log";
import { paymentProvider, providerByName } from "./payments";
import type { ClientCheckout, ProviderPayment } from "./payments/types";
import { makeTrackingToken } from "./tracking";
import { enqueueEmail, processNotifications } from "./notify";
import { raiseAlert } from "./alerts";
import { receiptEmail, statusEmail, refundEmail } from "./emails";
import { fmtDay, fmtTime } from "./time";
import { nextStatus, statusLabel, type OrderStatus } from "./order-status";
import { randomInt } from "node:crypto";

export type Order = typeof schema.orders.$inferSelect;
export type OrderItem = typeof schema.orderItems.$inferSelect;

const REF_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newRef = () => "AM-" + Array.from({ length: 6 }, () => REF_ALPHABET[randomInt(REF_ALPHABET.length)]).join("");

export type CheckoutResult =
  | { ok: true; orderRef: string; trackingToken: string; totalPaise: number; checkout: ClientCheckout; resumed: boolean }
  | { ok: true; alreadyPaid: true; orderRef: string; trackingToken: string }
  | { ok: false; code: "CLOSED"; message: string }
  | { ok: false; code: "INVALID"; message: string; field?: string }
  | { ok: false; code: "ITEMS_UNAVAILABLE"; message: string; issues: LineIssue[] }
  | { ok: false; code: "TOTAL_CHANGED"; message: string; totalPaise: number }
  | { ok: false; code: "KEY_REUSED"; message: string }
  | { ok: false; code: "PAYMENT_UNAVAILABLE"; message: string };

class StockConflict extends Error { constructor(public issues: LineIssue[]) { super("stock conflict"); } }

/** Server-side quote for a cart + fulfillment choice (also used by /api/quote). */
export async function buildQuote(input: { lines: CheckoutInput["lines"]; fulfillment: "PICKUP" | "DELIVERY"; pincode?: string }, now = new Date()) {
  const [settings, closures, catalog] = await Promise.all([loadSettings(), loadClosures(now), loadCatalog()]);
  const base = priceCart(catalog.products, input.lines, settings.tax, 0);
  let delivery: ReturnType<typeof quoteDelivery> | null = null;
  let quote: Quote = base;
  if (input.fulfillment === "DELIVERY" && input.pincode) {
    delivery = quoteDelivery(settings, closures, input.pincode, base.subtotalPaise, now);
    if (delivery.ok) quote = priceCart(catalog.products, input.lines, settings.tax, delivery.feePaise);
  }
  return {
    settings, closures, catalog, quote, delivery,
    store: storeStatus(settings, closures, now),
    slots: input.fulfillment === "PICKUP" ? pickupSlots(settings, closures, now) : [],
  };
}

export async function createCheckout(input: CheckoutInput, now = new Date()): Promise<CheckoutResult> {
  const requestHash = sha256(JSON.stringify({
    l: [...input.lines].map((l) => [l.productId, l.variantId, [...l.optionIds].sort(), l.quantity]).sort(),
    f: input.fulfillment, a: input.address ?? null, s: input.pickupSlot ?? null, c: input.customer, n: input.notes ?? "",
  }));

  // Idempotent retry: same key → same order (no second reservation, no second provider order).
  const existing = await db.query.orders.findFirst({ where: eq(schema.orders.idempotencyKey, input.idempotencyKey) });
  if (existing) return resumeExisting(existing, requestHash, input);

  const { settings, closures, quote, delivery, store } = await buildQuote({ lines: input.lines, fulfillment: input.fulfillment, pincode: input.address?.pincode }, now);
  if (!store.orderingOpen) return { ok: false, code: "CLOSED", message: store.reason ?? store.headline };
  if (quote.issues.length) return { ok: false, code: "ITEMS_UNAVAILABLE", message: "Some items in your cart are no longer available.", issues: quote.issues };

  let promisedAt: Date, promisedLabel: string, deliveryZone: string | null = null;
  if (input.fulfillment === "PICKUP") {
    if (!settings.pickup.enabled) return { ok: false, code: "INVALID", message: "Pickup is not available right now." };
    if (!input.pickupSlot || !isValidPickupSlot(settings, closures, input.pickupSlot, now)) {
      return { ok: false, code: "INVALID", field: "pickupSlot", message: "Please choose an available pickup time." };
    }
    promisedAt = new Date(input.pickupSlot);
    promisedLabel = `Pickup ${fmtDay(promisedAt)}, ${fmtTime(promisedAt)}`;
  } else {
    if (!input.address) return { ok: false, code: "INVALID", field: "address", message: "Please enter a delivery address." };
    if (!delivery || !delivery.ok) return { ok: false, code: "INVALID", field: "pincode", message: delivery && !delivery.ok ? delivery.error : "Please enter a PIN code." };
    promisedAt = delivery.dispatchDate;
    promisedLabel = delivery.promisedLabel;
    deliveryZone = delivery.zone.key;
  }
  if (quote.totalPaise !== input.expectedTotalPaise) {
    return { ok: false, code: "TOTAL_CHANGED", message: "Prices or delivery fees changed. Please review the updated total.", totalPaise: quote.totalPaise };
  }

  const provider = paymentProvider();
  const reservationExpiresAt = new Date(now.getTime() + env.reservationMinutes() * 60_000);
  let order: Order;
  try {
    order = await db.transaction(async (tx) => {
      const [o] = await tx.insert(schema.orders).values({
        ref: newRef(), fulfillment: input.fulfillment,
        customerName: input.customer.name, customerPhone: input.customer.phone, customerEmail: input.customer.email,
        address: input.fulfillment === "DELIVERY" && input.address && delivery?.ok ? { ...input.address, state: delivery.region } : null,
        deliveryZone, pickupSlotStart: input.fulfillment === "PICKUP" ? promisedAt : null,
        promisedAt, promisedLabel, notes: input.notes || null,
        subtotalPaise: quote.subtotalPaise, taxPaise: quote.taxPaise, taxMode: quote.taxMode, deliveryFeePaise: quote.deliveryFeePaise,
        totalPaise: quote.totalPaise, trackingNonce: randomToken(12), idempotencyKey: input.idempotencyKey, requestHash,
        paymentProvider: provider.name, reservationExpiresAt,
      }).returning();
      await tx.insert(schema.orderItems).values(quote.lines.map((l) => ({
        orderId: o.id, productId: l.productId, variantId: l.variantId, productName: l.productName, variantLabel: l.variantLabel,
        unitPricePaise: l.unitPricePaise, modifiers: l.modifiers.map(({ group, label, pricePaise }) => ({ group, label, pricePaise })),
        quantity: l.quantity, lineTotalPaise: l.lineTotalPaise, taxRateBps: l.taxRateBps, taxPaise: l.taxPaise,
      })));
      await reserveStock(tx, o.id, quote);
      await tx.insert(schema.orderEvents).values({ orderId: o.id, type: "status", status: "PENDING_PAYMENT", message: "Order placed — waiting for payment confirmation", actor: "customer" });
      return o;
    });
  } catch (e) {
    if (e instanceof StockConflict) return { ok: false, code: "ITEMS_UNAVAILABLE", message: "Someone just bought the last one. Your other items are still in your cart.", issues: e.issues };
    if ((e as { code?: string }).code === "23505") { // concurrent double-submit with the same key
      const again = await db.query.orders.findFirst({ where: eq(schema.orders.idempotencyKey, input.idempotencyKey) });
      if (again) return resumeExisting(again, requestHash, input);
    }
    throw e;
  }
  return attachProviderOrder(order, input, false);
}

async function reserveStock(tx: Tx, orderId: string, quote: Quote) {
  const perVariant = new Map<number, { qty: number; lineKey: string; name: string }>();
  for (const l of quote.lines) {
    if (!l.stockTracked) continue;
    const prev = perVariant.get(l.variantId);
    perVariant.set(l.variantId, { qty: (prev?.qty ?? 0) + l.quantity, lineKey: l.lineKey, name: `${l.productName} (${l.variantLabel})` });
  }
  const productIds = [...new Set(quote.lines.map((l) => l.productId))];
  const unavailable = await tx.select({ id: schema.products.id }).from(schema.products)
    .where(and(inArray(schema.products.id, productIds), eq(schema.products.isAvailable, false)));
  if (unavailable.length) {
    throw new StockConflict(quote.lines.filter((l) => unavailable.some((u) => u.id === l.productId))
      .map((l) => ({ lineKey: l.lineKey, code: "SOLD_OUT", message: `${l.productName} (${l.variantLabel}) just sold out.`, available: 0 })));
  }
  const issues: LineIssue[] = [];
  // Lock in a consistent order (variant id) to avoid deadlocks between concurrent checkouts.
  for (const [variantId, r] of [...perVariant.entries()].sort((a, b) => a[0] - b[0])) {
    const res = await tx.update(schema.variants)
      .set({ stock: sql`${schema.variants.stock} - ${r.qty}` })
      .where(and(eq(schema.variants.id, variantId), sql`${schema.variants.stock} >= ${r.qty}`, eq(schema.variants.isAvailable, true)))
      .returning({ stock: schema.variants.stock });
    if (!res.length) {
      const [cur] = await tx.select({ stock: schema.variants.stock }).from(schema.variants).where(eq(schema.variants.id, variantId));
      issues.push({ lineKey: r.lineKey, code: cur?.stock ? "INSUFFICIENT_STOCK" : "SOLD_OUT", available: cur?.stock ?? 0,
        message: cur?.stock ? `Only ${cur.stock} × ${r.name} left.` : `${r.name} just sold out.` });
      continue;
    }
    await tx.insert(schema.stockReservations).values({ orderId, variantId, quantity: r.qty });
  }
  if (issues.length) throw new StockConflict(issues); // rolls back every reservation in this transaction
}

async function resumeExisting(o: Order, requestHash: string, input: CheckoutInput): Promise<CheckoutResult> {
  const token = makeTrackingToken(o);
  if (o.requestHash !== requestHash) return { ok: false, code: "KEY_REUSED", message: "Your cart changed. Please try again." };
  if (o.status !== "PENDING_PAYMENT") {
    if (["EXPIRED", "CANCELLED"].includes(o.status)) return { ok: false, code: "KEY_REUSED", message: "That checkout expired. Please try again." };
    return { ok: true, alreadyPaid: true, orderRef: o.ref, trackingToken: token };
  }
  return attachProviderOrder(o, input, true);
}

async function attachProviderOrder(order: Order, input: CheckoutInput, resumed: boolean): Promise<CheckoutResult> {
  const provider = providerByName(order.paymentProvider);
  let providerOrderId = order.providerOrderId;
  if (!providerOrderId) {
    try {
      const po = await provider.createOrder({ amountPaise: order.totalPaise, currency: "INR", receipt: order.ref, notes: { order_ref: order.ref } });
      if (po.amountPaise !== order.totalPaise) throw new Error("provider amount mismatch");
      providerOrderId = po.id;
      await db.transaction(async (tx) => {
        await tx.update(schema.orders).set({ providerOrderId, updatedAt: new Date() }).where(eq(schema.orders.id, order.id));
        await tx.insert(schema.payments).values({ orderId: order.id, provider: provider.name, providerOrderId: po.id, status: "created", amountPaise: order.totalPaise, currency: "INR" });
      });
    } catch (e) {
      log.error("payment provider order creation failed", { orderRef: order.ref, err: String((e as Error).message) });
      await db.transaction(async (tx) => {
        await releaseReservations(tx, order.id);
        await tx.update(schema.orders).set({ status: "CANCELLED", updatedAt: new Date() }).where(and(eq(schema.orders.id, order.id), eq(schema.orders.status, "PENDING_PAYMENT")));
        await tx.insert(schema.orderEvents).values({ orderId: order.id, type: "status", status: "CANCELLED", message: "Payment could not be started — nothing was charged", actor: "system" });
      });
      return { ok: false, code: "PAYMENT_UNAVAILABLE", message: "We couldn't start the payment. Nothing was charged — please try again in a minute." };
    }
  }
  const token = makeTrackingToken(order);
  const checkout: ClientCheckout = provider.name === "razorpay"
    ? { provider: "razorpay", keyId: env.razorpayKeyId(), providerOrderId, amountPaise: order.totalPaise, currency: "INR",
        name: "Ammima's Masala", description: `Order ${order.ref}`,
        prefill: { name: input.customer.name, email: input.customer.email, contact: `+91${input.customer.phone}` } }
    : { provider: "mock", providerOrderId, checkoutUrl: `/pay/mock/${providerOrderId}#t=${token}` };
  return { ok: true, orderRef: order.ref, trackingToken: token, totalPaise: order.totalPaise, checkout, resumed };
}

export async function releaseReservations(tx: Tx, orderId: string) {
  const active = await tx.select().from(schema.stockReservations)
    .where(and(eq(schema.stockReservations.orderId, orderId), eq(schema.stockReservations.state, "active")))
    .orderBy(asc(schema.stockReservations.variantId)).for("update");
  for (const r of active) {
    await tx.update(schema.variants).set({ stock: sql`${schema.variants.stock} + ${r.quantity}` }).where(eq(schema.variants.id, r.variantId));
    await tx.update(schema.stockReservations).set({ state: "released" }).where(eq(schema.stockReservations.id, r.id));
  }
}

/** Re-reserve stock for an order whose reservation lapsed (late payment). Returns false if any item can't be fulfilled. */
async function rereserve(tx: Tx, orderId: string): Promise<boolean> {
  const items = await tx.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, orderId));
  const products = await tx.select().from(schema.products).where(inArray(schema.products.id, items.map((i) => i.productId)));
  if (products.some((p) => !p.isAvailable)) return false;
  const perVariant = new Map<number, number>();
  for (const i of items) perVariant.set(i.variantId, (perVariant.get(i.variantId) ?? 0) + i.quantity);
  const vs = await tx.select().from(schema.variants).where(inArray(schema.variants.id, [...perVariant.keys()])).orderBy(asc(schema.variants.id)).for("update");
  for (const v of vs) if (!v.isAvailable || (v.stock !== null && v.stock < perVariant.get(v.id)!)) return false;
  for (const v of vs) {
    if (v.stock === null) continue;
    await tx.update(schema.variants).set({ stock: sql`${schema.variants.stock} - ${perVariant.get(v.id)!}` }).where(eq(schema.variants.id, v.id));
    await tx.insert(schema.stockReservations).values({ orderId, variantId: v.id, quantity: perVariant.get(v.id)!, state: "consumed" });
  }
  return true;
}

export type PaidOutcome = "released" | "duplicate" | "refund" | "mismatch" | "not_found" | "not_captured";

/**
 * The single, idempotent path that releases an order to the kitchen. Called from the signed webhook,
 * the browser return/verify endpoint and the reconciliation sweep — whichever arrives first wins; the
 * rest are no-ops. The order row is locked, so concurrent calls serialise.
 */
export async function confirmPayment(p: ProviderPayment, source: "webhook" | "verify" | "reconcile"): Promise<PaidOutcome> {
  if (p.status !== "captured") return "not_captured";
  type RefundReq = { orderId: string; paymentId: string; amount: number; reason: string };
  let refundNeeded = null as RefundReq | null;
  let outcome = "duplicate" as PaidOutcome;

  await db.transaction(async (tx) => {
    const [order] = await tx.select().from(schema.orders).where(eq(schema.orders.providerOrderId, p.orderId)).for("update");
    if (!order) { outcome = "not_found"; return; }

    await tx.insert(schema.payments).values({
      orderId: order.id, provider: order.paymentProvider, providerOrderId: p.orderId, providerPaymentId: p.id,
      status: "captured", amountPaise: p.amountPaise, currency: p.currency, method: p.method,
    }).onConflictDoUpdate({ target: schema.payments.providerPaymentId, set: { status: "captured", method: p.method, updatedAt: new Date() } });

    if (p.amountPaise !== order.totalPaise || p.currency !== "INR") {
      outcome = "mismatch";
      await tx.insert(schema.orderEvents).values({ orderId: order.id, type: "payment", message: `Payment amount/currency mismatch (${source}) — held for review`, actor: "provider", visibleToCustomer: false });
      refundNeeded = { orderId: order.id, paymentId: p.id, amount: p.amountPaise, reason: "amount_mismatch" };
      return;
    }

    if (order.status === "PENDING_PAYMENT" || order.status === "EXPIRED" || order.status === "CANCELLED") {
      if (order.status !== "PENDING_PAYMENT") {
        const ok = await rereserve(tx, order.id);
        if (!ok) {
          await tx.update(schema.orders).set({ status: "REFUND_PENDING", paidAt: new Date(), updatedAt: new Date() }).where(eq(schema.orders.id, order.id));
          await tx.insert(schema.orderEvents).values({ orderId: order.id, type: "status", status: "REFUND_PENDING",
            message: "Your payment arrived after your reservation expired and an item has since sold out. A full refund has been started — nothing will be sent to the kitchen.", actor: "system" });
          refundNeeded = { orderId: order.id, paymentId: p.id, amount: p.amountPaise, reason: "late_payment_sold_out" };
          outcome = "refund";
          return;
        }
      } else {
        await tx.update(schema.stockReservations).set({ state: "consumed" })
          .where(and(eq(schema.stockReservations.orderId, order.id), eq(schema.stockReservations.state, "active")));
      }
      const now = new Date();
      await tx.update(schema.orders).set({ status: "PAID", paidAt: now, kitchenReleasedAt: now, updatedAt: now }).where(eq(schema.orders.id, order.id));
      await tx.insert(schema.orderEvents).values({ orderId: order.id, type: "status", status: "PAID", message: "Payment confirmed — your order has been sent to our kitchen", actor: "provider" });
      const items = await tx.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id));
      const email = receiptEmail({ ...order, status: "PAID" }, items, makeTrackingToken(order));
      await enqueueEmail(tx, { orderId: order.id, kind: "receipt", dedupeKey: `receipt:${order.id}`, to: order.customerEmail, ...email });
      outcome = "released";
      return;
    }
    // Already paid. A different payment id for the same order is a double charge → refund it.
    const captured = await tx.select().from(schema.payments).where(and(eq(schema.payments.orderId, order.id), eq(schema.payments.status, "captured")));
    if (captured.some((c) => c.providerPaymentId !== p.id)) {
      const firstPaid = captured.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
      if (firstPaid.providerPaymentId !== p.id) {
        refundNeeded = { orderId: order.id, paymentId: p.id, amount: p.amountPaise, reason: "duplicate_payment" };
        outcome = "refund";
      }
    }
  });

  log.info("payment confirmation processed", { source, outcome, providerOrderId: p.orderId });
  if (outcome === "not_found") {
    await raiseAlert({ kind: "payment_unmatched", severity: "critical", dedupeKey: `unmatched:${p.id}`, message: `Captured payment ${p.id} does not match any order. Check the payment dashboard.` });
  }
  if (outcome === "mismatch") {
    await raiseAlert({ kind: "payment_amount_mismatch", severity: "critical", dedupeKey: `mismatch:${p.id}`, orderId: refundNeeded!.orderId, message: `Payment ${p.id} amount/currency does not match its order. The order was NOT sent to the kitchen.` });
  }
  if (refundNeeded) await issueRefund(refundNeeded);
  if (outcome === "released") processNotifications().catch((e) => log.warn("notify after payment failed", { err: String(e) }));
  return outcome;
}

async function issueRefund(r: { orderId: string; paymentId: string; amount: number; reason: string }) {
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, r.orderId) });
  if (!order) return;
  try {
    await providerByName(order.paymentProvider).refund(r.paymentId, r.amount);
    await db.transaction(async (tx) => {
      await tx.update(schema.payments).set({ status: "refunded", updatedAt: new Date() }).where(eq(schema.payments.providerPaymentId, r.paymentId));
      if (order.status === "REFUND_PENDING" || r.reason === "late_payment_sold_out") {
        await tx.update(schema.orders).set({ status: "REFUNDED", updatedAt: new Date() }).where(eq(schema.orders.id, order.id));
        await tx.insert(schema.orderEvents).values({ orderId: order.id, type: "status", status: "REFUNDED", message: "Full refund issued to your original payment method (allow 5–7 working days)", actor: "system" });
      } else {
        await tx.insert(schema.orderEvents).values({ orderId: order.id, type: "payment", message: `Extra payment refunded (${r.reason.replace(/_/g, " ")})`, actor: "system" });
      }
      const e = refundEmail(order, r.amount, makeTrackingToken(order));
      await enqueueEmail(tx, { orderId: order.id, kind: "refund", dedupeKey: `refund:${r.paymentId}`, to: order.customerEmail, ...e });
    });
    await raiseAlert({ kind: `refund_${r.reason}`, severity: "warning", dedupeKey: `refund:${r.paymentId}`, orderId: order.id, message: `Automatic refund issued for order ${order.ref} (${r.reason.replace(/_/g, " ")}).` });
  } catch (e) {
    await raiseAlert({ kind: "refund_failed", severity: "critical", dedupeKey: `refund_failed:${r.paymentId}`, orderId: order.id, message: `Automatic refund FAILED for order ${order.ref} (payment ${r.paymentId}). Refund manually in the payment dashboard.` });
    log.error("refund failed", { orderRef: order.ref, err: String((e as Error).message) });
  }
}

export async function recordPaymentFailure(p: ProviderPayment, source: string) {
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.providerOrderId, p.orderId) });
  if (!order) return;
  await db.transaction(async (tx) => {
    const ins = await tx.insert(schema.payments).values({
      orderId: order.id, provider: order.paymentProvider, providerOrderId: p.orderId, providerPaymentId: p.id, status: "failed",
      amountPaise: p.amountPaise, currency: p.currency, method: p.method, errorCode: p.errorCode ?? null, errorDescription: p.errorDescription?.slice(0, 200) ?? null,
    }).onConflictDoNothing({ target: schema.payments.providerPaymentId }).returning({ id: schema.payments.id });
    if (ins.length) {
      await tx.insert(schema.orderEvents).values({ orderId: order.id, type: "payment", message: "A payment attempt was declined — nothing was charged", actor: "provider", visibleToCustomer: true });
    }
  });
  log.info("payment failure recorded", { source, providerOrderId: p.orderId });
}

/** Ask the provider about an order's payments and confirm if captured (used by "check again" and the sweep). */
export async function reconcileOrder(order: Order): Promise<"paid" | "pending" | "failed" | "none"> {
  if (!order.providerOrderId) return "none";
  const payments = await providerByName(order.paymentProvider).listOrderPayments(order.providerOrderId);
  const captured = payments.find((x) => x.status === "captured");
  if (captured) { await confirmPayment(captured, "reconcile"); return "paid"; }
  if (payments.some((x) => x.status === "authorized")) return "pending";
  for (const f of payments.filter((x) => x.status === "failed")) await recordPaymentFailure(f, "reconcile");
  return payments.length ? "failed" : "none";
}

/** Sweep: reconcile pending orders with the provider, then expire unpaid ones and release their stock. */
export async function sweepPendingOrders(now = new Date()) {
  const pending = await db.select().from(schema.orders)
    .where(and(eq(schema.orders.status, "PENDING_PAYMENT"), lt(schema.orders.createdAt, new Date(now.getTime() - 60_000))))
    .limit(100);
  let expired = 0, paid = 0;
  for (const o of pending) {
    let state: Awaited<ReturnType<typeof reconcileOrder>> = "none";
    try { state = await reconcileOrder(o); } catch (e) { log.warn("reconcile failed", { orderRef: o.ref, err: String((e as Error).message) }); continue; }
    if (state === "paid") { paid++; continue; }
    const graceMs = state === "pending" ? 30 * 60_000 : 0; // authorised-but-not-captured payments get extra time
    if (o.reservationExpiresAt.getTime() + graceMs < now.getTime()) {
      await db.transaction(async (tx) => {
        const [locked] = await tx.select().from(schema.orders).where(eq(schema.orders.id, o.id)).for("update");
        if (locked.status !== "PENDING_PAYMENT") return;
        await releaseReservations(tx, o.id);
        await tx.update(schema.orders).set({ status: "EXPIRED", updatedAt: new Date() }).where(eq(schema.orders.id, o.id));
        await tx.insert(schema.orderEvents).values({ orderId: o.id, type: "status", status: "EXPIRED", message: "Payment was not completed, so this order was not placed. Nothing was charged.", actor: "system" });
      });
      expired++;
    }
  }
  return { checked: pending.length, expired, paid };
}

// ───────────────────────── Staff actions (authorization is enforced by the caller via requireStaff) ─────────────────────────

export type StaffActor = { id: number; name: string; role: "OWNER" | "KITCHEN" };

async function audit(tx: Tx, actor: StaffActor, action: string, target: string, details?: object) {
  await tx.insert(schema.auditLog).values({ userId: actor.id, action, target, details: details ?? null });
}

export async function advanceOrder(orderId: string, from: OrderStatus, actor: StaffActor): Promise<{ ok: boolean; message?: string }> {
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!o) return { ok: false, message: "Order not found" };
    if (o.status !== from) return { ok: false, message: "This order was updated by someone else. Refreshing." };
    const to = nextStatus(o.status, o.fulfillment);
    if (!to) return { ok: false, message: "No further status for this order" };
    const now = new Date();
    await tx.update(schema.orders).set({ status: to, updatedAt: now, ...(to === "ACCEPTED" ? { acceptedAt: now } : {}) }).where(eq(schema.orders.id, o.id));
    await tx.insert(schema.orderEvents).values({ orderId: o.id, type: "status", status: to, message: statusLabel(to, o.fulfillment), actor: `staff:${actor.name}` });
    await audit(tx, actor, "order.advance", o.ref, { from, to });
    if (to === "READY_FOR_PICKUP" || to === "OUT_FOR_DELIVERY") {
      const e = statusEmail(o, to, makeTrackingToken(o));
      await enqueueEmail(tx, { orderId: o.id, kind: "status_update", dedupeKey: `status:${o.id}:${to}`, to: o.customerEmail, ...e });
    }
    return { ok: true };
  }).then(async (r) => { if (r.ok) processNotifications().catch(() => {}); return r; });
}

export async function setEstimate(orderId: string, estimatedAt: Date, note: string | undefined, actor: StaffActor) {
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!o || !["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(o.status)) return { ok: false, message: "Order can't be updated" };
    await tx.update(schema.orders).set({ estimatedAt, updatedAt: new Date() }).where(eq(schema.orders.id, o.id));
    const what = o.fulfillment === "PICKUP" ? "Estimated ready time" : "Estimated dispatch";
    await tx.insert(schema.orderEvents).values({ orderId: o.id, type: "eta", message: `${what} updated: ${fmtDay(estimatedAt)}, ${fmtTime(estimatedAt)}${note ? ` — ${note}` : ""}`, actor: `staff:${actor.name}` });
    await audit(tx, actor, "order.eta", o.ref, { estimatedAt });
    return { ok: true };
  });
}

export async function addCustomerNote(orderId: string, message: string, actor: StaffActor) {
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId));
    if (!o || o.status === "PENDING_PAYMENT") return { ok: false, message: "Order can't be updated" };
    await tx.insert(schema.orderEvents).values({ orderId: o.id, type: "note", message, actor: `staff:${actor.name}` });
    await audit(tx, actor, "order.note", o.ref);
    return { ok: true };
  });
}

/** OWNER ONLY (enforced by the route): cancel a paid order and refund in full. */
export async function cancelAndRefund(orderId: string, reason: string, actor: StaffActor) {
  if (actor.role !== "OWNER") return { ok: false, message: "Only the owner can cancel and refund orders." };
  const res = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)).for("update");
    if (!o || !["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP"].includes(o.status)) return null;
    const [pay] = await tx.select().from(schema.payments).where(and(eq(schema.payments.orderId, o.id), eq(schema.payments.status, "captured")));
    await tx.update(schema.orders).set({ status: "REFUND_PENDING", updatedAt: new Date() }).where(eq(schema.orders.id, o.id));
    await tx.insert(schema.orderEvents).values({ orderId: o.id, type: "status", status: "CANCELLED", message: `Order cancelled by Ammima's Masala — ${reason}. A full refund has been started.`, actor: `staff:${actor.name}` });
    await audit(tx, actor, "order.cancel_refund", o.ref, { reason });
    return pay ? { orderId: o.id, paymentId: pay.providerPaymentId!, amount: pay.amountPaise } : null;
  });
  if (!res) return { ok: false, message: "This order can't be cancelled at its current stage." };
  await issueRefund({ ...res, reason: "owner_cancelled" });
  return { ok: true };
}

export async function getOrderWithDetails(where: { id?: string; ref?: string }) {
  const order = await db.query.orders.findFirst({ where: where.id ? eq(schema.orders.id, where.id) : eq(schema.orders.ref, where.ref!) });
  if (!order) return null;
  const [items, events] = await Promise.all([
    db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, order.id)),
    db.select().from(schema.orderEvents).where(eq(schema.orderEvents.orderId, order.id)).orderBy(asc(schema.orderEvents.createdAt), asc(schema.orderEvents.id)),
  ]);
  return { order, items, events };
}
