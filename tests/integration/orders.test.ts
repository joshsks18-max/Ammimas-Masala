import { beforeEach, describe, expect, it } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildQuote, confirmPayment, createCheckout, recordPaymentFailure, sweepPendingOrders } from "@/lib/orders";
import { mock, mockGatewayPay } from "@/lib/payments/mock";
import { makeTrackingToken, orderFromToken } from "@/lib/tracking";
import { KITCHEN_VISIBLE } from "@/lib/order-status";
import { checkoutInput, defaultOptionIds, resetDb, variantOf } from "./helpers";

async function priced(lines: Parameters<typeof buildQuote>[0]["lines"]) {
  const { quote } = await buildQuote({ lines, fulfillment: "DELIVERY", pincode: "600004" });
  return quote.totalPaise;
}
const kitchenCount = async () => (await db.select().from(schema.orders).where(inArray(schema.orders.status, KITCHEN_VISIBLE))).length;

describe("checkout → payment → kitchen", () => {
  beforeEach(resetDb, 60_000);

  it("prices on the server, reserves stock and is idempotent on retry", async () => {
    const { product, variant } = await variantOf("signature-chilli-powder", "250 g");
    const opts = await defaultOptionIds(product.id);
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: opts, quantity: 2 }];
    const total = await priced(lines);
    expect(total).toBe(2 * 13500);
    const input = checkoutInput(lines, total);
    const a = await createCheckout(input);
    const b = await createCheckout(input); // retry (double-click / network retry)
    expect(a.ok && "checkout" in a).toBe(true);
    expect(b.ok && "checkout" in b && b.resumed).toBe(true);
    if (!a.ok || !("checkout" in a) || !b.ok || !("checkout" in b)) throw new Error("unexpected");
    expect(b.orderRef).toBe(a.orderRef);
    expect(b.checkout.providerOrderId).toBe(a.checkout.providerOrderId);
    const v = await db.query.variants.findFirst({ where: eq(schema.variants.id, variant.id) });
    expect(v!.stock).toBe(40 - 2); // reserved once, not twice
    expect(await kitchenCount()).toBe(0); // nothing reaches the kitchen before payment
  });

  it("rejects a total the customer didn't see", async () => {
    const { product, variant } = await variantOf("homemade-ghee", "500 g");
    const r = await createCheckout(checkoutInput([{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }], 100));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.code).toBe("TOTAL_CHANGED");
  });

  it("releases exactly one kitchen order and one receipt even with duplicate/concurrent confirmations", async () => {
    const { product, variant } = await variantOf("homemade-ghee", "500 g");
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }];
    const r = await createCheckout(checkoutInput(lines, await priced(lines)));
    if (!r.ok || !("checkout" in r)) throw new Error("checkout failed");
    const pay = await mockGatewayPay(r.checkout.providerOrderId, "success", "card");
    const p = await mock.fetchPayment(pay.paymentId);
    const outcomes = await Promise.all([confirmPayment(p, "webhook"), confirmPayment(p, "verify"), confirmPayment(p, "webhook"), confirmPayment(p, "reconcile")]);
    expect(outcomes.filter((o) => o === "released")).toHaveLength(1);
    expect(outcomes.filter((o) => o === "duplicate")).toHaveLength(3);
    expect(await kitchenCount()).toBe(1);
    const receipts = await db.select().from(schema.notifications).where(eq(schema.notifications.kind, "receipt"));
    expect(receipts).toHaveLength(1);
    const order = await db.query.orders.findFirst({ where: eq(schema.orders.ref, r.orderRef) });
    expect(order!.status).toBe("PAID");
    const reservations = await db.select().from(schema.stockReservations).where(eq(schema.stockReservations.orderId, order!.id));
    expect(reservations.every((x) => x.state === "consumed")).toBe(true);
  });

  it("holds an order whose paid amount doesn't match and raises a critical alert", async () => {
    const { product, variant } = await variantOf("homemade-ghee", "250 g");
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }];
    const r = await createCheckout(checkoutInput(lines, await priced(lines)));
    if (!r.ok || !("checkout" in r)) throw new Error("checkout failed");
    const out = await confirmPayment({ id: "pay_tampered", orderId: r.checkout.providerOrderId, status: "captured", amountPaise: 100, currency: "INR", method: "card" }, "webhook");
    expect(out).toBe("mismatch");
    expect(await kitchenCount()).toBe(0);
    const alerts = await db.select().from(schema.alerts).where(eq(schema.alerts.kind, "payment_amount_mismatch"));
    expect(alerts).toHaveLength(1);
    const wrongCurrency = await confirmPayment({ id: "pay_usd", orderId: r.checkout.providerOrderId, status: "captured", amountPaise: r.totalPaise, currency: "USD", method: "card" }, "webhook");
    expect(wrongCurrency).toBe("mismatch");
  });

  it("a declined payment sends nothing to the kitchen and keeps the order retryable", async () => {
    const { product, variant } = await variantOf("organic-turmeric-powder", "250 g");
    const opts = await defaultOptionIds(product.id);
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: opts, quantity: 1 }];
    const input = checkoutInput(lines, await priced(lines));
    const r = await createCheckout(input);
    if (!r.ok || !("checkout" in r)) throw new Error("checkout failed");
    const pay = await mockGatewayPay(r.checkout.providerOrderId, "declined", "card");
    await recordPaymentFailure(await mock.fetchPayment(pay.paymentId), "webhook");
    expect(await kitchenCount()).toBe(0);
    const again = await createCheckout(input); // customer retries with the same cart
    expect(again.ok && "checkout" in again && again.orderRef).toBe(r.orderRef);
    const retryPay = await mockGatewayPay(r.checkout.providerOrderId, "success", "upi");
    expect(await confirmPayment(await mock.fetchPayment(retryPay.paymentId), "webhook")).toBe("released");
    expect(await kitchenCount()).toBe(1);
  });

  it("two customers racing for the last unit: one reservation wins, the other is told before paying", async () => {
    const { product, variant } = await variantOf("signature-chilli-powder", "1 kg + 200 g free");
    await db.update(schema.variants).set({ stock: 1 }).where(eq(schema.variants.id, variant.id));
    const opts = await defaultOptionIds(product.id);
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: opts, quantity: 1 }];
    const total = await priced(lines);
    const results = await Promise.all([
      createCheckout(checkoutInput(lines, total, { customer: { name: "Customer A", phone: "9876500001", email: "a@example.com" } })),
      createCheckout(checkoutInput(lines, total, { customer: { name: "Customer B", phone: "9876500002", email: "b@example.com" } })),
    ]);
    const winners = results.filter((x) => x.ok);
    const losers = results.filter((x) => !x.ok);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(!losers[0].ok && losers[0].code).toBe("ITEMS_UNAVAILABLE");
    const v = await db.query.variants.findFirst({ where: eq(schema.variants.id, variant.id) });
    expect(v!.stock).toBe(0);
    // Only the winner ever got a provider order (so the loser could never be charged).
    expect((await db.select().from(schema.mockGatewayOrders)).length).toBe(1);
  });

  it("a payment that arrives after the reservation expired and the item sold out is refunded, never sent to the kitchen", async () => {
    const { product, variant } = await variantOf("signature-chilli-powder", "1 kg + 200 g free");
    await db.update(schema.variants).set({ stock: 1 }).where(eq(schema.variants.id, variant.id));
    const opts = await defaultOptionIds(product.id);
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: opts, quantity: 1 }];
    const total = await priced(lines);
    const slow = await createCheckout(checkoutInput(lines, total));
    if (!slow.ok || !("checkout" in slow)) throw new Error("checkout failed");
    // Reservation lapses; the sweep expires it and releases the unit.
    await db.update(schema.orders).set({ reservationExpiresAt: new Date(Date.now() - 60_000), createdAt: new Date(Date.now() - 30 * 60_000) }).where(eq(schema.orders.ref, slow.orderRef));
    const sw = await sweepPendingOrders();
    expect(sw.expired).toBe(1);
    // Someone else buys the released unit and pays.
    const fast = await createCheckout(checkoutInput(lines, total, { customer: { name: "Fast", phone: "9876500003", email: "f@example.com" } }));
    if (!fast.ok || !("checkout" in fast)) throw new Error("second checkout failed");
    const fp = await mockGatewayPay(fast.checkout.providerOrderId, "success", "card");
    expect(await confirmPayment(await mock.fetchPayment(fp.paymentId), "webhook")).toBe("released");
    // Now the slow customer's bank finally confirms.
    const sp = await mockGatewayPay(slow.checkout.providerOrderId, "success", "card");
    expect(await confirmPayment(await mock.fetchPayment(sp.paymentId), "webhook")).toBe("refund");
    const slowOrder = await db.query.orders.findFirst({ where: eq(schema.orders.ref, slow.orderRef) });
    expect(slowOrder!.status).toBe("REFUNDED");
    expect(slowOrder!.kitchenReleasedAt).toBeNull();
    const [refunded] = await db.select().from(schema.mockGatewayPayments).where(eq(schema.mockGatewayPayments.id, sp.paymentId));
    expect(refunded.status).toBe("refunded");
    const v = await db.query.variants.findFirst({ where: eq(schema.variants.id, variant.id) });
    expect(v!.stock).toBe(0);
  });

  it("a late payment is still honoured if the item is still available", async () => {
    const { product, variant } = await variantOf("homemade-ghee", "1 kg + 200 g free");
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }];
    const r = await createCheckout(checkoutInput(lines, await priced(lines)));
    if (!r.ok || !("checkout" in r)) throw new Error("checkout failed");
    await db.update(schema.orders).set({ reservationExpiresAt: new Date(Date.now() - 60_000), createdAt: new Date(Date.now() - 30 * 60_000) }).where(eq(schema.orders.ref, r.orderRef));
    await sweepPendingOrders();
    const pay = await mockGatewayPay(r.checkout.providerOrderId, "success", "card");
    expect(await confirmPayment(await mock.fetchPayment(pay.paymentId), "webhook")).toBe("released");
  });

  it("the sweep reconciles a captured payment whose webhook never arrived (customer closed the tab)", async () => {
    const { product, variant } = await variantOf("homemade-ghee", "250 g");
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }];
    const r = await createCheckout(checkoutInput(lines, await priced(lines)));
    if (!r.ok || !("checkout" in r)) throw new Error("checkout failed");
    await mockGatewayPay(r.checkout.providerOrderId, "success", "card"); // webhooks disabled in this test env
    await db.update(schema.orders).set({ createdAt: new Date(Date.now() - 5 * 60_000) }).where(eq(schema.orders.ref, r.orderRef));
    const sw = await sweepPendingOrders();
    expect(sw.paid).toBe(1);
    expect(await kitchenCount()).toBe(1);
  });

  it("a second, different payment for an already-paid order is refunded automatically", async () => {
    const { product, variant } = await variantOf("homemade-ghee", "250 g");
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }];
    const r = await createCheckout(checkoutInput(lines, await priced(lines)));
    if (!r.ok || !("checkout" in r)) throw new Error("checkout failed");
    const p1 = await mockGatewayPay(r.checkout.providerOrderId, "success", "card");
    const p2 = await mockGatewayPay(r.checkout.providerOrderId, "success", "upi");
    expect(await confirmPayment(await mock.fetchPayment(p1.paymentId), "webhook")).toBe("released");
    expect(await confirmPayment(await mock.fetchPayment(p2.paymentId), "webhook")).toBe("refund");
    const [second] = await db.select().from(schema.mockGatewayPayments).where(eq(schema.mockGatewayPayments.id, p2.paymentId));
    expect(second.status).toBe("refunded");
    expect(await kitchenCount()).toBe(1);
  });

  it("tracking tokens are unguessable and order-specific", async () => {
    const { product, variant } = await variantOf("homemade-ghee", "250 g");
    const lines = [{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }];
    const total = await priced(lines);
    const a = await createCheckout(checkoutInput(lines, total));
    const b = await createCheckout(checkoutInput(lines, total, { customer: { name: "Other", phone: "9876500009", email: "o@example.com" } }));
    if (!a.ok || !("trackingToken" in a) || !b.ok || !("trackingToken" in b)) throw new Error("checkout failed");
    expect((await orderFromToken(a.trackingToken))?.ref).toBe(a.orderRef);
    const forged = `${b.orderRef}.${a.trackingToken.split(".")[1]}`; // A's MAC on B's ref
    expect(await orderFromToken(forged)).toBeNull();
    expect(await orderFromToken(`${a.orderRef}.${"0".repeat(32)}`)).toBeNull();
    expect(await orderFromToken(a.orderRef)).toBeNull();
    const order = await db.query.orders.findFirst({ where: eq(schema.orders.ref, a.orderRef) });
    expect(makeTrackingToken(order!)).toBe(a.trackingToken);
  });

  it("stock can never go negative (database constraint)", async () => {
    const { variant } = await variantOf("homemade-ghee", "250 g");
    await expect(db.execute(sql`update variants set stock = -1 where id = ${variant.id}`)).rejects.toThrow();
    const rows = await db.select().from(schema.variants).where(and(eq(schema.variants.id, variant.id)));
    expect(rows[0].stock).toBeGreaterThanOrEqual(0);
  });
});
