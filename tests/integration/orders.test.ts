import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createCheckout } from "@/lib/orders/checkout";
import { processProviderPayment } from "@/lib/orders/payment";
import { alertUnacceptedOrders, expireReservations, reconcilePayments, runMaintenance } from "@/lib/orders/maintenance";
import { istInstant, type HoursConfig } from "@/lib/hours";
import { mockSettle } from "@/lib/payments/mock";
import { findOrderByToken } from "@/lib/orders/lookup";
import { POST as webhook } from "@/app/api/webhooks/razorpay/route";
import { CHILLI_500, GHEE_1KG, GHEE_GIFT, checkout, enableTestGiftWrap, input, pay, sendWebhook, setStock } from "./helpers";

const gheeGift = { variantId: GHEE_1KG, optionIds: [GHEE_GIFT], quantity: 1 };
const chilli = { variantId: CHILLI_500, optionIds: [] as string[], quantity: 2 };

beforeEach(async () => {
  await enableTestGiftWrap();
  await setStock(GHEE_1KG, 5);
});

describe("checkout pricing on the server", () => {
  it("computes items, modifiers, delivery fee and GST; snapshots purchased items", async () => {
    // Chennai PIN → sample ₹40 delivery (no free shipping); ₹850 + ₹60 test gift wrap + 2 × ₹449
    const r = await checkout([gheeGift, chilli]);
    const o = await db.order.findUniqueOrThrow({ where: { id: r.order.id }, include: { items: true } });
    expect(o.subtotalPaise).toBe(85000 + 6000 + 2 * 44900);
    expect(o.modifiersPaise).toBe(6000);
    expect(o.deliveryFeePaise).toBe(4000);
    expect(o.totalPaise).toBe(184800);
    expect(o.items.map((i) => i.unitPricePaise)).toEqual([91000, 44900]);
    expect(o.items[0].modifiers).toEqual([{ group: "Gift wrap", name: "Gift wrap", priceDeltaPaise: 6000 }]);
    expect(r.order.payments[0].amountPaise).toBe(184800);
  });

  it("charges the zone fee outside Chennai, with no free-shipping threshold", async () => {
    const r = await checkout([{ variantId: CHILLI_500, optionIds: [], quantity: 3 }], { pincode: "110001", city: "New Delhi", state: "Delhi" });
    expect(r.order.deliveryFeePaise).toBe(8000);
    expect(r.order.totalPaise).toBe(3 * 44900 + 8000);
  });

  it("rejects unserviceable PINs before any payment", async () => {
    const r = await createCheckout(input([chilli], { pincode: "901234" }));
    expect(r).toMatchObject({ ok: false, code: "FULFILLMENT", field: "pincode" });
  });

  it("same checkout key → same order (safe retry, no second reservation)", async () => {
    const i = input([gheeGift]);
    const a = await createCheckout(i);
    const b = await createCheckout(i);
    expect(a.ok && b.ok && a.orderRef === b.orderRef).toBe(true);
    const stock = await db.productVariant.findUniqueOrThrow({ where: { id: GHEE_1KG } });
    expect(stock.stockQty).toBe(4);
  });
});

describe("payment confirmation", () => {
  it("successful payment + duplicate webhooks → exactly one kitchen order and one receipt", async () => {
    const r = await checkout([gheeGift]);
    const p = await pay(r.providerOrderId, "success");
    const first = await sendWebhook(p.paymentId, "payment.captured", "evt_same");
    const dupe = await sendWebhook(p.paymentId, "payment.captured", "evt_same");
    const orderPaid = await sendWebhook(p.paymentId, "order.paid");
    expect(first.json.result).toBe("RELEASED");
    expect(dupe.json.duplicate).toBe(true);
    expect(orderPaid.json.result).toBe("ALREADY_PAID");
    // the browser callback path arriving late is also a no-op
    const fetched = await (await import("@/lib/payments/mock")).mockProvider.fetchPayment(p.paymentId);
    expect(await processProviderPayment(fetched, "callback")).toBe("ALREADY_PAID");

    const o = await db.order.findUniqueOrThrow({ where: { id: r.order.id }, include: { events: true, notifications: true } });
    expect(o.status).toBe("PAID");
    expect(o.releasedToKitchenAt).not.toBeNull();
    expect(o.events.filter((e) => e.type === "PAID")).toHaveLength(1);
    expect(o.notifications.filter((n) => n.kind === "RECEIPT")).toHaveLength(1);
    expect(o.reservationState).toBe("CONSUMED");
  });

  it("concurrent webhook + callback race still releases once", async () => {
    const r = await checkout([gheeGift]);
    const p = await pay(r.providerOrderId, "success");
    const fetched = await (await import("@/lib/payments/mock")).mockProvider.fetchPayment(p.paymentId);
    const results = await Promise.all([processProviderPayment(fetched, "webhook"), processProviderPayment(fetched, "callback"), processProviderPayment(fetched, "poll")]);
    expect(results.filter((x) => x === "RELEASED")).toHaveLength(1);
    expect(await db.orderEvent.count({ where: { orderId: r.order.id, type: "PAID" } })).toBe(1);
  });

  it("rejects webhooks with a bad signature", async () => {
    const res = await webhook(new Request("http://t/api/webhooks/razorpay", { method: "POST", headers: { "X-Razorpay-Signature": "0".repeat(64) }, body: "{}" }));
    expect(res.status).toBe(400);
  });

  it("amount mismatch is flagged and never reaches the kitchen", async () => {
    const r = await checkout([gheeGift]);
    const res = await processProviderPayment({ id: "pay_fake", order_id: r.providerOrderId, amount: 100, currency: "INR", status: "captured" }, "webhook");
    expect(res).toBe("MISMATCH");
    const o = await db.order.findUniqueOrThrow({ where: { id: r.order.id } });
    expect(o.status).toBe("PENDING_PAYMENT");
    expect(await db.alert.count({ where: { kind: "PAYMENT_MISMATCH", orderId: o.id } })).toBe(1);
  });

  it("declined payment leaves order unpaid, nothing to kitchen, no emails", async () => {
    const r = await checkout([gheeGift]);
    const p = await pay(r.providerOrderId, "decline");
    await sendWebhook(p.paymentId, "payment.failed");
    const o = await db.order.findUniqueOrThrow({ where: { id: r.order.id }, include: { payments: true, notifications: true, events: true } });
    expect(o.status).toBe("PENDING_PAYMENT");
    expect(o.payments[0].status).toBe("FAILED");
    expect(o.notifications).toHaveLength(0);
    expect(o.releasedToKitchenAt).toBeNull();
    expect(o.events.some((e) => e.type.startsWith("PAYMENT_FAILED"))).toBe(true);
    // retry on the same order succeeds afterwards
    const p2 = await pay(r.providerOrderId, "success");
    expect((await sendWebhook(p2.paymentId, "payment.captured")).json.result).toBe("RELEASED");
  });

  it("delayed confirmation: pending → reconcile picks up the capture without any webhook", async () => {
    const r = await checkout([gheeGift]);
    const p = await pay(r.providerOrderId, "pending");
    expect(await processProviderPayment(await (await import("@/lib/payments/mock")).mockProvider.fetchPayment(p.paymentId), "callback")).toBe("PENDING");
    // Bank approves later; pretend every webhook was lost (APP_URL is unreachable in tests).
    await mockSettle(p.paymentId, "captured");
    await db.payment.updateMany({ where: { orderId: r.order.id }, data: { createdAt: new Date(Date.now() - 5 * 60000) } });
    await reconcilePayments();
    expect((await db.order.findUniqueOrThrow({ where: { id: r.order.id } })).status).toBe("PAID");
  });
});

describe("stock & the last item", () => {
  it("two simultaneous checkouts for the last unit: exactly one wins, the other is told which item sold out", async () => {
    await setStock(GHEE_1KG, 1);
    const [a, b] = await Promise.all([createCheckout(input([gheeGift])), createCheckout(input([{ ...gheeGift, optionIds: [] }, chilli]))]);
    const wins = [a, b].filter((x) => x.ok);
    const loses = [a, b].filter((x) => !x.ok);
    expect(wins).toHaveLength(1);
    expect(loses).toHaveLength(1);
    const lost = loses[0] as Extract<typeof a, { ok: false }>;
    expect(lost.code).toBe("CART_PROBLEM");
    expect(lost.quote!.lines.find((l) => l.variantId === GHEE_1KG)!.problem).toBe("SOLD_OUT");
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: GHEE_1KG } })).stockQty).toBe(0);
  });

  it("expired reservation releases stock; nothing reaches the kitchen", async () => {
    await setStock(GHEE_1KG, 1);
    const r = await checkout([gheeGift]);
    await db.order.update({ where: { id: r.order.id }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
    expect(await expireReservations()).toBeGreaterThanOrEqual(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: r.order.id } })).status).toBe("EXPIRED");
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: GHEE_1KG } })).stockQty).toBe(1);
  });

  it("late payment after the last unit was resold → automatic full refund, never sent to kitchen", async () => {
    await setStock(GHEE_1KG, 1);
    const slow = await checkout([gheeGift]);
    await db.order.update({ where: { id: slow.order.id }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
    await expireReservations();
    const fast = await checkout([gheeGift]); // takes the released unit
    await sendWebhook((await pay(fast.providerOrderId, "success")).paymentId, "payment.captured");
    const late = await pay(slow.providerOrderId, "success");
    const res = await sendWebhook(late.paymentId, "payment.captured");
    expect(res.json.result).toBe("REFUND_REQUIRED");
    await new Promise((r) => setTimeout(r, 200));
    await runMaintenance();
    const o = await db.order.findUniqueOrThrow({ where: { id: slow.order.id }, include: { payments: true } });
    expect(o.status).toBe("REFUNDED");
    expect(o.releasedToKitchenAt).toBeNull();
    expect(o.payments[0].refundId).toBeTruthy();
    expect((await db.order.findUniqueOrThrow({ where: { id: fast.order.id } })).status).toBe("PAID");
  });

  it("late payment with stock still available re-reserves and releases normally", async () => {
    await setStock(GHEE_1KG, 3);
    const r = await checkout([gheeGift]);
    await db.order.update({ where: { id: r.order.id }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
    await expireReservations();
    expect((await sendWebhook((await pay(r.providerOrderId, "success")).paymentId, "payment.captured")).json.result).toBe("RELEASED");
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: GHEE_1KG } })).stockQty).toBe(2);
  });
});

describe("customer privacy & timeline", () => {
  it("orders are only reachable by their own token", async () => {
    const r = await checkout([gheeGift]);
    expect((await findOrderByToken(r.token))?.id).toBe(r.order.id);
    expect(await findOrderByToken(r.token.slice(0, -1) + (r.token.endsWith("A") ? "B" : "A"))).toBeNull();
    expect(await findOrderByToken("../../etc")).toBeNull();
    expect(await findOrderByToken(r.order.ref)).toBeNull();
  });

  it("maintenance never advances a kitchen timeline on its own", async () => {
    const r = await checkout([gheeGift]);
    await sendWebhook((await pay(r.providerOrderId, "success")).paymentId, "payment.captured");
    await db.order.update({ where: { id: r.order.id }, data: { paidAt: new Date(Date.now() - 3 * 3600000) } });
    await runMaintenance();
    const o = await db.order.findUniqueOrThrow({ where: { id: r.order.id } });
    expect(o.status).toBe("PAID"); // still waiting for staff
  });

  it("alerts on an unaccepted paid order during opening hours, but not overnight", async () => {
    const day = [["10:00", "19:00"]] as [string, string][];
    const hours: HoursConfig = { weeklyHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day }, closures: [], pickupLeadMinutes: 60, pickupSlotMinutes: 60, pickupDaysAhead: 2, dispatchCutoff: "14:00" };
    const r = await checkout([gheeGift]);
    await sendWebhook((await pay(r.providerOrderId, "success")).paymentId, "payment.captured");
    await db.order.update({ where: { id: r.order.id }, data: { paidAt: istInstant(2026, 10, 29, 22 * 60) } }); // paid 10 PM
    expect(await alertUnacceptedOrders(istInstant(2026, 10, 30, 2 * 60), 30, hours)).toBe(0); // 2 AM: quiet
    expect(await alertUnacceptedOrders(istInstant(2026, 10, 30, 10 * 60 + 5), 30, hours)).toBe(0); // only just opened
    await alertUnacceptedOrders(istInstant(2026, 10, 30, 10 * 60 + 45), 30, hours); // 10:45 AM: still not accepted
    expect(await db.alert.count({ where: { kind: "PAID_ORDER_NOT_ACCEPTED", orderId: r.order.id } })).toBe(1);
  });
});
