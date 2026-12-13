import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { createCheckout, type CheckoutInput } from "@/lib/orders/checkout";
import { buildWebhook, mockPay, type MockOutcome } from "@/lib/payments/mock";
import { POST as webhook } from "@/app/api/webhooks/razorpay/route";

export function input(cart: CheckoutInput["cart"], over: Partial<CheckoutInput> = {}): CheckoutInput {
  return {
    checkoutKey: randomUUID(),
    cart,
    fulfillment: "DELIVERY",
    customerName: "Test Customer",
    phone: "9876543210",
    email: "customer@example.test",
    addressLine1: "12 Test Street, Mylapore",
    city: "Chennai",
    state: "Tamil Nadu",
    pincode: "600004",
    ...over,
  };
}

export async function checkout(cart: CheckoutInput["cart"], over: Partial<CheckoutInput> = {}) {
  const r = await createCheckout(input(cart, over));
  if (!r.ok) throw new Error("checkout failed: " + r.code + " " + r.message);
  const order = await db.order.findUniqueOrThrow({ where: { ref: r.orderRef }, include: { payments: true } });
  return { ...r, order, providerOrderId: order.payments[0].providerOrderId };
}

export async function pay(providerOrderId: string, outcome: MockOutcome) {
  return mockPay(providerOrderId, outcome);
}

export async function sendWebhook(paymentId: string, event: string, eventId?: string) {
  const w = await buildWebhook(paymentId, event, eventId);
  const res = await webhook(new Request("http://test/api/webhooks/razorpay", { method: "POST", headers: w.headers, body: w.body }));
  return { status: res.status, json: await res.json(), eventId: w.headers["X-Razorpay-Event-Id"] };
}

export const GHEE_1KG = "v_homemade-ghee_1kg";
export const GHEE_500G = "v_homemade-ghee_500g";
export const PODI_500G = "v_curry-leaf-idli-podi_500g";
export const GHEE_NOTE = "g_homemade-ghee_note_0";
export const GHEE_GIFT = "g_homemade-ghee_wrap_0";
export const CHILLI_500 = "v_signature-chilli-powder_500g";

/** Gift wrap has no approved price, so it ships hidden. Tests switch it on with a TEST-ONLY price of ₹60. */
export async function enableTestGiftWrap() {
  await db.modifierOption.update({ where: { id: GHEE_GIFT }, data: { active: true, priceDeltaPaise: 6000 } });
}

export async function setStock(variantId: string, qty: number | null, soldOut = false) {
  await db.productVariant.update({ where: { id: variantId }, data: { stockQty: qty, soldOut } });
}
