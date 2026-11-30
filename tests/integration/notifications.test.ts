import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildQuote, confirmPayment, createCheckout } from "@/lib/orders";
import { mock, mockGatewayPay } from "@/lib/payments/mock";
import { processNotifications } from "@/lib/notify";
import { checkUnacknowledgedOrders } from "@/lib/alerts";
import { checkoutInput, resetDb, variantOf } from "./helpers";

async function paidOrder() {
  const { product, variant } = await variantOf("homemade-ghee", "250 g");
  const lines = [{ productId: product.id, variantId: variant.id, optionIds: [], quantity: 1 }];
  const { quote } = await buildQuote({ lines, fulfillment: "DELIVERY", pincode: "600004" });
  const r = await createCheckout(checkoutInput(lines, quote.totalPaise));
  if (!r.ok || !("checkout" in r)) throw new Error("checkout failed");
  const pay = await mockGatewayPay(r.checkout.providerOrderId, "success", "card");
  await confirmPayment(await mock.fetchPayment(pay.paymentId), "webhook");
  return r.orderRef;
}

describe("receipt email failure & alerts", () => {
  beforeEach(resetDb, 60_000);
  afterEach(() => { delete process.env.EMAIL_SIMULATE_FAILURE; });

  it("keeps the order in the kitchen when email fails, retries with backoff, then delivers", async () => {
    process.env.EMAIL_SIMULATE_FAILURE = "1";
    const ref = await paidOrder();
    await new Promise((r) => setTimeout(r, 300)); // let the fire-and-forget attempt finish
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.ref, ref));
    expect(order.status).toBe("PAID"); // order unaffected by the email outage
    let [n] = await db.select().from(schema.notifications).where(eq(schema.notifications.orderId, order.id));
    expect(n.status).toBe("pending");
    expect(n.attempts).toBeGreaterThanOrEqual(1);
    expect(n.lastError).toContain("simulated");
    expect(n.nextAttemptAt.getTime()).toBeGreaterThan(Date.now()); // backoff scheduled

    delete process.env.EMAIL_SIMULATE_FAILURE; // provider recovers
    await db.update(schema.notifications).set({ nextAttemptAt: new Date(Date.now() - 1000) }).where(eq(schema.notifications.id, n.id));
    const res = await processNotifications();
    expect(res.sent).toBeGreaterThanOrEqual(1);
    [n] = await db.select().from(schema.notifications).where(eq(schema.notifications.id, n.id));
    expect(n.status).toBe("sent");
  });

  it("gives up after 8 attempts and raises an alert to contact the customer", async () => {
    process.env.EMAIL_SIMULATE_FAILURE = "1";
    const ref = await paidOrder();
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.ref, ref));
    for (let i = 0; i < 9; i++) {
      await db.execute(sql`update notifications set next_attempt_at = now() - interval '1 second' where status = 'pending'`);
      await processNotifications();
    }
    const [n] = await db.select().from(schema.notifications).where(eq(schema.notifications.orderId, order.id));
    expect(n.status).toBe("dead");
    const alerts = await db.select().from(schema.alerts).where(eq(schema.alerts.kind, "email_failed"));
    expect(alerts).toHaveLength(1);
  });

  it("alerts when a paid order isn't acknowledged by the kitchen, and auto-resolves when accepted", async () => {
    const ref = await paidOrder();
    await db.update(schema.orders).set({ kitchenReleasedAt: new Date(Date.now() - 30 * 60_000) }).where(eq(schema.orders.ref, ref));
    expect(await checkUnacknowledgedOrders(20)).toBe(1);
    expect(await checkUnacknowledgedOrders(20)).toBe(1);
    let open = await db.select().from(schema.alerts).where(eq(schema.alerts.kind, "paid_order_not_acknowledged"));
    expect(open).toHaveLength(1); // deduplicated
    await db.update(schema.orders).set({ status: "ACCEPTED" }).where(eq(schema.orders.ref, ref));
    await checkUnacknowledgedOrders(20);
    open = await db.select().from(schema.alerts).where(eq(schema.alerts.kind, "paid_order_not_acknowledged"));
    expect(open[0].resolvedAt).not.toBeNull();
  });
});
