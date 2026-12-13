// Turning a provider payment into exactly one kitchen order.
//
// Every path (webhook, browser callback, "check again" button, reconcile cron) funnels into
// processProviderPayment(). It is idempotent: the order row is locked with SELECT ... FOR UPDATE
// and moves PENDING_PAYMENT/EXPIRED → PAID at most once; the receipt email is a unique outbox row.
import type { Prisma } from "@prisma/client";
import { db } from "../db";
import { log } from "../log";
import { raiseAlert } from "../alerts";
import { paymentProvider } from "../payments";
import type { ProviderPayment } from "../payments/types";
import { enqueue, processOutbox } from "../notify/outbox";

export type ProcessResult =
  | "RELEASED" // order newly released to the kitchen
  | "ALREADY_PAID"
  | "PENDING"
  | "FAILED"
  | "REFUND_REQUIRED"
  | "MISMATCH"
  | "UNKNOWN_ORDER";

const PAID_LIKE = new Set(["PAID", "ACCEPTED", "PACKING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"]);

export async function processProviderPayment(p: ProviderPayment, source: "webhook" | "callback" | "poll" | "reconcile"): Promise<ProcessResult> {
  if (!p || typeof p.order_id !== "string" || typeof p.id !== "string" || !Number.isInteger(p.amount)) return "UNKNOWN_ORDER";
  const payment = await db.payment.findUnique({ where: { providerOrderId: p.order_id }, include: { order: true } });
  if (!payment) {
    await raiseAlert("PAYMENT_PROCESSING_FAILED", `unknown:${p.id}`, `Payment ${p.id} references provider order ${p.order_id}, which this store did not create.`);
    return "UNKNOWN_ORDER";
  }
  const order = payment.order;

  // Confirm amount, currency and order reference before anything reaches the kitchen.
  if (p.amount !== order.totalPaise || p.currency !== "INR" || payment.amountPaise !== order.totalPaise) {
    await db.payment.update({ where: { id: payment.id }, data: { status: "FLAGGED", providerPaymentId: p.id, errorDescription: "Amount/currency mismatch" } });
    await raiseAlert("PAYMENT_MISMATCH", p.id, `Payment ${p.id} for order ${order.ref} is ${p.amount} ${p.currency}; expected ${order.totalPaise} INR. Not released to kitchen.`, order.id);
    return "MISMATCH";
  }

  if (p.status === "authorized") {
    // Auto-capture should be on in the Razorpay dashboard; capture here as a fallback.
    try {
      p = await paymentProvider().capture(p.id, p.amount, p.currency);
    } catch {
      p = await paymentProvider().fetchPayment(p.id); // may already be captured
    }
  }

  if (p.status === "captured") {
    const provOrder = await paymentProvider().fetchOrder(p.order_id);
    if (provOrder.receipt !== order.ref) {
      await db.payment.update({ where: { id: payment.id }, data: { status: "FLAGGED", errorDescription: "Order reference mismatch" } });
      await raiseAlert("PAYMENT_MISMATCH", `ref:${p.id}`, `Payment ${p.id}: provider receipt does not match order ${order.ref}.`, order.id);
      return "MISMATCH";
    }
    const r = await markPaid(order.id, payment.id, p, source);
    if (r === "RELEASED" || r === "REFUND_REQUIRED") void processOutbox(5, order.id).catch(() => undefined);
    if (r === "REFUND_REQUIRED") void refundOrder(order.id).catch(() => undefined);
    return r;
  }

  if (p.status === "failed") {
    // A failure never downgrades a captured payment, and never touches the kitchen.
    const updated = await db.payment.updateMany({
      where: { id: payment.id, status: { in: ["CREATED", "PENDING", "FAILED"] } },
      data: { status: "FAILED", providerPaymentId: p.id, method: p.method ?? null, errorCode: p.error_code ?? null, errorDescription: p.error_description ?? null },
    });
    if (updated.count && order.status === "PENDING_PAYMENT") {
      const already = await db.orderEvent.findFirst({ where: { orderId: order.id, type: `PAYMENT_FAILED:${p.id}` } });
      if (!already)
        await db.orderEvent.create({
          data: { orderId: order.id, type: `PAYMENT_FAILED:${p.id}`, message: "Payment was declined. No money was taken — you can try again or use another method.", source: "PROVIDER" },
        });
    }
    return PAID_LIKE.has(order.status) ? "ALREADY_PAID" : "FAILED";
  }

  if (p.status === "created") {
    await db.payment.updateMany({ where: { id: payment.id, status: "CREATED" }, data: { status: "PENDING", providerPaymentId: p.id } });
    return "PENDING";
  }
  return PAID_LIKE.has(order.status) ? "ALREADY_PAID" : "PENDING";
}

async function markPaid(orderId: string, paymentRowId: string, p: ProviderPayment, source: string): Promise<ProcessResult> {
  return db.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ status: string; reservationState: string }[]>`
      SELECT status, "reservationState" FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    const pay = await tx.payment.findUniqueOrThrow({ where: { id: paymentRowId } });

    if (PAID_LIKE.has(locked.status)) {
      if (pay.providerPaymentId && pay.providerPaymentId !== p.id && pay.status === "CAPTURED") {
        // Customer somehow paid twice for one order: flag for refund of the second payment.
        await raiseAlert("DUPLICATE_PAYMENT", p.id, `Second captured payment ${p.id} on already-paid order. Refund it from the Razorpay dashboard.`, orderId);
      }
      return "ALREADY_PAID" as const;
    }

    await tx.payment.update({ where: { id: paymentRowId }, data: { status: "CAPTURED", providerPaymentId: p.id, method: p.method ?? null, errorCode: null, errorDescription: null } });

    if (locked.reservationState !== "RESERVED") {
      // Reservation lapsed (customer paid very late). Try to take stock again.
      const ok = await reReserve(tx, orderId);
      if (!ok) {
        await tx.order.update({ where: { id: orderId }, data: { status: "REFUND_PENDING", paidAt: new Date() } });
        await tx.orderEvent.create({
          data: { orderId, type: "REFUND_REQUIRED", status: "REFUND_PENDING", message: "Payment received, but an item sold out before it was confirmed. A full refund has been started.", source: "SYSTEM" },
        });
        await enqueue(tx, orderId, "REFUND_NOTICE");
        return "REFUND_REQUIRED" as const;
      }
    }

    const now = new Date();
    await tx.order.update({
      where: { id: orderId },
      data: { status: "PAID", paidAt: now, releasedToKitchenAt: now, reservationState: "CONSUMED" },
    });
    await tx.orderEvent.create({
      data: { orderId, type: "PAID", status: "PAID", message: "Payment confirmed. Your order is with Ammima's kitchen.", source: "PROVIDER" },
    });
    await enqueue(tx, orderId, "RECEIPT");
    log.info("order released to kitchen", { orderId, source });
    return "RELEASED" as const;
  });
}

async function reReserve(tx: Prisma.TransactionClient, orderId: string): Promise<boolean> {
  const items = await tx.orderItem.findMany({ where: { orderId }, include: { variant: true } });
  const per = new Map<string, number>();
  for (const i of items) if (i.variant.stockQty !== null) per.set(i.variantId, (per.get(i.variantId) ?? 0) + i.quantity);
  const taken: [string, number][] = [];
  for (const [variantId, qty] of per) {
    const n = await tx.$executeRaw`UPDATE "ProductVariant" SET "stockQty" = "stockQty" - ${qty}
      WHERE id = ${variantId} AND "stockQty" >= ${qty} AND "soldOut" = false AND active = true`;
    if (n !== 1) {
      // Put back anything taken so far; the order is refunded instead.
      for (const [id, q] of taken) await tx.$executeRaw`UPDATE "ProductVariant" SET "stockQty" = "stockQty" + ${q} WHERE id = ${id}`;
      return false;
    }
    taken.push([variantId, qty]);
  }
  await tx.order.update({ where: { id: orderId }, data: { reservationState: "RESERVED" } });
  return true;
}

/** Refund a paid order that cannot be fulfilled (or that the owner cancelled). Idempotent. */
export async function refundOrder(orderId: string): Promise<boolean> {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
  const pay = order.payments.find((p) => p.status === "CAPTURED");
  if (!pay || !pay.providerPaymentId) return false;
  if (pay.refundId) return true;
  try {
    const r = await paymentProvider().refund(pay.providerPaymentId, pay.amountPaise, { order_ref: order.ref });
    await db.$transaction([
      db.payment.update({ where: { id: pay.id }, data: { status: "REFUNDED", refundId: r.id } }),
      db.order.update({ where: { id: orderId }, data: { status: "REFUNDED" } }),
      db.orderEvent.create({ data: { orderId, type: "REFUNDED", status: "REFUNDED", message: "Refund issued to your original payment method (usually 5–7 working days).", source: "PROVIDER" } }),
    ]);
    return true;
  } catch (e) {
    await raiseAlert("REFUND_FAILED", orderId, `Automatic refund for order ${order.ref} failed (${String(e).slice(0, 120)}). Refund manually in the Razorpay dashboard.`, orderId);
    return false;
  }
}
