import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "../env";
import { hmacHex, randomToken, safeEqual } from "../crypto";
import { log } from "../log";
import type { PaymentProvider, ProviderPayment } from "./types";
import { signWebhook, type WebhookEvent } from "./webhook";

/**
 * MOCK PAYMENT GATEWAY — development & automated tests only (refused when SITE_MODE=live).
 * It mirrors Razorpay's contract exactly: order ids, checkout signature (HMAC of "order_id|payment_id"),
 * webhook payload shape, X-Razorpay-Signature / X-Razorpay-Event-Id headers, and at-least-once delivery
 * (each webhook is delivered twice by default to exercise idempotency).
 * Card numbers typed on the mock checkout page are mapped to a scenario in the browser and never sent here.
 */
const MOCK_KEY_SECRET = () => process.env.MOCK_KEY_SECRET ?? "mock_key_secret_for_tests_only";

const toPayment = (p: typeof schema.mockGatewayPayments.$inferSelect, currency = "INR"): ProviderPayment => ({
  id: p.id, orderId: p.providerOrderId, status: p.status as ProviderPayment["status"], amountPaise: p.amountPaise, currency, method: p.method,
  errorCode: p.status === "failed" ? "BAD_REQUEST_ERROR" : null,
  errorDescription: p.status === "failed" ? "Payment declined by issuing bank (test card)" : null,
});

export const mock: PaymentProvider = {
  name: "mock",
  async createOrder({ amountPaise, currency, receipt }) {
    const id = `order_mock_${randomToken(10)}`;
    await db.insert(schema.mockGatewayOrders).values({ id, receipt, amountPaise, currency });
    return { id, amountPaise, currency, receipt };
  },
  verifyCheckoutSignature(orderId, paymentId, signature) {
    return safeEqual(hmacHex(MOCK_KEY_SECRET(), `${orderId}|${paymentId}`), signature);
  },
  async fetchPayment(id) {
    const [p] = await db.select().from(schema.mockGatewayPayments).where(eq(schema.mockGatewayPayments.id, id));
    if (!p) throw new Error("mock payment not found");
    return toPayment(p);
  },
  async listOrderPayments(orderId) {
    const rows = await db.select().from(schema.mockGatewayPayments).where(eq(schema.mockGatewayPayments.providerOrderId, orderId));
    return rows.map((r) => toPayment(r));
  },
  async refund(paymentId) {
    await db.update(schema.mockGatewayPayments).set({ status: "refunded" }).where(eq(schema.mockGatewayPayments.id, paymentId));
    return { id: `rfnd_mock_${randomToken(8)}`, status: "processed" };
  },
};

export type MockScenario = "success" | "declined" | "pending";

/** Gateway-side: the customer submitted the mock checkout form. */
export async function mockGatewayPay(providerOrderId: string, scenario: MockScenario, method: "card" | "upi") {
  const [order] = await db.select().from(schema.mockGatewayOrders).where(eq(schema.mockGatewayOrders.id, providerOrderId));
  if (!order) throw new Error("unknown mock order");
  const paymentId = `pay_mock_${randomToken(10)}`;
  const status = scenario === "success" ? "captured" : scenario === "declined" ? "failed" : "authorized";
  await db.insert(schema.mockGatewayPayments).values({ id: paymentId, providerOrderId, status, amountPaise: order.amountPaise, method });

  const delay = Number(process.env.MOCK_WEBHOOK_DELAY_MS ?? 1500);
  if (scenario === "success") dispatch(order, paymentId, "payment.captured", "captured", method, delay);
  if (scenario === "declined") dispatch(order, paymentId, "payment.failed", "failed", method, delay);
  if (scenario === "pending") {
    // Bank confirms later (e.g. UPI collect / 3-D Secure delay): capture and notify after a longer delay.
    const later = Number(process.env.MOCK_PENDING_CAPTURE_MS ?? 20_000);
    setTimeout(async () => {
      await db.update(schema.mockGatewayPayments).set({ status: "captured" }).where(eq(schema.mockGatewayPayments.id, paymentId));
      dispatch(order, paymentId, "payment.captured", "captured", method, 0);
    }, later);
  }
  const signature = scenario === "declined" ? null : hmacHex(MOCK_KEY_SECRET(), `${providerOrderId}|${paymentId}`);
  return { paymentId, signature, status };
}

function dispatch(order: { id: string; amountPaise: number; currency: string; receipt: string }, paymentId: string, event: string, status: string, method: string, delay: number) {
  const body: WebhookEvent = {
    entity: "event", event, created_at: Math.floor(Date.now() / 1000),
    payload: {
      payment: { entity: {
        id: paymentId, order_id: order.id, amount: order.amountPaise, currency: order.currency, status, method,
        error_code: status === "failed" ? "BAD_REQUEST_ERROR" : null,
        error_description: status === "failed" ? "Payment declined by issuing bank (test card)" : null,
      } },
    },
  };
  const raw = JSON.stringify(body);
  const eventId = `evt_mock_${randomToken(10)}`;
  const copies = Number(process.env.MOCK_WEBHOOK_DUPLICATES ?? 2);
  const url = `${process.env.MOCK_WEBHOOK_TARGET ?? env.appUrl()}/api/payments/webhook`;
  for (let i = 0; i < copies; i++) {
    setTimeout(() => {
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Razorpay-Signature": signWebhook(raw), "X-Razorpay-Event-Id": eventId },
        body: raw,
      }).catch((e) => log.warn("mock webhook delivery failed", { err: String(e) }));
    }, delay + i * 400);
  }
}
