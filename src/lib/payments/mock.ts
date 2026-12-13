// Local test-mode gateway that mirrors Razorpay's Orders/Payments API shapes and its
// webhook + checkout signature scheme. Used for development and automated launch
// journeys when Razorpay's sandbox is unreachable. Disabled when APP_ENV=production.
import { randomBytes } from "node:crypto";
import { db } from "../db";
import { env } from "../env";
import { hmacHex } from "./signature";
import type { PaymentProvider, ProviderPayment } from "./types";

const rid = (prefix: string) => prefix + "_" + randomBytes(7).toString("base64url").replace(/[-_]/g, "x");

function toPayment(p: { id: string; orderId: string; amount: number; currency: string; status: string; method: string; errorCode: string | null; errorDescription: string | null }): ProviderPayment {
  return { id: p.id, order_id: p.orderId, amount: p.amount, currency: p.currency, status: p.status as ProviderPayment["status"], method: p.method, error_code: p.errorCode, error_description: p.errorDescription };
}

export const mockProvider: PaymentProvider = {
  name: "mock",
  get keyId() {
    return env().RAZORPAY_KEY_ID;
  },
  async createOrder({ amountPaise, currency, receipt, notes }) {
    const o = await db.mockGatewayOrder.create({ data: { id: rid("order"), amount: amountPaise, currency, receipt, notes } });
    return { id: o.id, amount: o.amount, currency: o.currency, receipt: o.receipt, status: o.status };
  },
  async fetchOrder(id) {
    const o = await db.mockGatewayOrder.findUniqueOrThrow({ where: { id } });
    return { id: o.id, amount: o.amount, currency: o.currency, receipt: o.receipt, status: o.status, notes: o.notes as Record<string, string> };
  },
  async fetchPayment(id) {
    return toPayment(await db.mockGatewayPayment.findUniqueOrThrow({ where: { id } }));
  },
  async listOrderPayments(orderId) {
    return (await db.mockGatewayPayment.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } })).map(toPayment);
  },
  async capture(id) {
    return toPayment(await db.mockGatewayPayment.update({ where: { id }, data: { status: "captured" } }));
  },
  async refund(id, amount) {
    const p = await db.mockGatewayPayment.findUniqueOrThrow({ where: { id } });
    if (p.status !== "captured") throw new Error("Only captured payments can be refunded");
    if (amount > p.amount) throw new Error("Refund exceeds payment");
    await db.mockGatewayPayment.update({ where: { id }, data: { status: "refunded" } });
    return { id: rid("rfnd") };
  },
  hostedCheckoutUrl: (orderId) => `/test-gateway/${encodeURIComponent(orderId)}`,
};

export type MockOutcome = "success" | "decline" | "pending";

/** Simulate the customer paying on the gateway page. Returns the redirect callback fields. */
export async function mockPay(orderId: string, outcome: MockOutcome, cardNetwork = "RuPay") {
  const o = await db.mockGatewayOrder.findUniqueOrThrow({ where: { id: orderId } });
  const status = outcome === "success" ? "captured" : outcome === "decline" ? "failed" : "created";
  const p = await db.mockGatewayPayment.create({
    data: {
      id: rid("pay"), orderId, amount: o.amount, currency: o.currency, status, method: "card", cardNetwork,
      errorCode: outcome === "decline" ? "BAD_REQUEST_ERROR" : null,
      errorDescription: outcome === "decline" ? "Your payment has been declined by the bank (test card)." : null,
    },
  });
  if (outcome === "success") {
    await db.mockGatewayOrder.update({ where: { id: orderId }, data: { status: "paid" } });
    // Razorpay sends both payment.captured and order.paid; we also redeliver one to prove idempotency.
    void deliverWebhooks(p.id, ["payment.captured", "order.paid"], true);
  } else if (outcome === "decline") {
    await db.mockGatewayOrder.update({ where: { id: orderId }, data: { status: "attempted" } });
    void deliverWebhooks(p.id, ["payment.failed"], false);
  }
  return { paymentId: p.id, signature: hmacHex(env().RAZORPAY_KEY_SECRET, `${orderId}|${p.id}`), status };
}

/** Settle a pending payment later (simulates delayed bank / UPI confirmation). */
export async function mockSettle(paymentId: string, outcome: "captured" | "failed") {
  const p = await db.mockGatewayPayment.update({ where: { id: paymentId }, data: { status: outcome, errorCode: outcome === "failed" ? "BAD_REQUEST_ERROR" : null } });
  if (outcome === "captured") await db.mockGatewayOrder.update({ where: { id: p.orderId }, data: { status: "paid" } });
  await deliverWebhooks(paymentId, outcome === "captured" ? ["payment.captured", "order.paid"] : ["payment.failed"], false);
}

/** Build a Razorpay-format signed webhook delivery for a simulated payment. */
export async function buildWebhook(paymentId: string, event: string, eventId = "evt_" + randomBytes(8).toString("hex")) {
  const p = await db.mockGatewayPayment.findUniqueOrThrow({ where: { id: paymentId } });
  const o = await db.mockGatewayOrder.findUniqueOrThrow({ where: { id: p.orderId } });
  const payment = { entity: { id: p.id, entity: "payment", amount: p.amount, currency: p.currency, status: p.status, order_id: p.orderId, method: p.method, card: { network: p.cardNetwork }, error_code: p.errorCode, error_description: p.errorDescription } };
  const payload = event === "order.paid" ? { payment, order: { entity: { id: o.id, amount: o.amount, currency: o.currency, receipt: o.receipt, status: o.status, notes: o.notes } } } : { payment };
  const body = JSON.stringify({ entity: "event", account_id: "acc_test", event, contains: Object.keys(payload), payload, created_at: Math.floor(Date.now() / 1000) });
  return { body, headers: { "Content-Type": "application/json", "X-Razorpay-Signature": hmacHex(env().RAZORPAY_WEBHOOK_SECRET, body), "X-Razorpay-Event-Id": eventId } };
}

export async function deliverWebhooks(paymentId: string, events: string[], duplicateFirst: boolean) {
  const sends = await Promise.all(events.map((ev) => buildWebhook(paymentId, ev)));
  if (duplicateFirst && sends[0]) sends.push(sends[0]); // same event id redelivered
  // Small delay so the browser redirect and webhook race, like the real gateway.
  await new Promise((r) => setTimeout(r, 300));
  for (const s of sends) {
    try {
      await fetch(new URL("/api/webhooks/razorpay", internalBaseUrl()), { method: "POST", headers: s.headers, body: s.body });
    } catch {
      // A real gateway retries; our reconcile job is the backstop in either case.
    }
  }
}

function internalBaseUrl() {
  return process.env.INTERNAL_BASE_URL || env().APP_URL;
}
