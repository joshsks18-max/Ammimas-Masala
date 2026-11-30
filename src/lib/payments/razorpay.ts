import "server-only";
import { env } from "../env";
import { hmacHex, safeEqual } from "../crypto";
import type { PaymentProvider, ProviderPayment } from "./types";

/**
 * Razorpay (supports RuPay debit/credit cards, UPI, netbanking, wallets).
 * Card data is entered only inside Razorpay's hosted Standard Checkout; this server never sees it.
 * Uses the REST API directly (no SDK) — https://razorpay.com/docs/api/
 */
const API = "https://api.razorpay.com/v1";

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = Buffer.from(`${env.razorpayKeyId()}:${env.razorpayKeySecret()}`).toString("base64");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (body as { error?: { code?: string; description?: string } }).error;
    throw new Error(`Razorpay ${path.split("/")[1]} failed: ${res.status} ${err?.code ?? ""}`);
  }
  return body as T;
}

type RzpPayment = { id: string; order_id: string; status: ProviderPayment["status"]; amount: number; currency: string; method?: string; error_code?: string | null; error_description?: string | null };
export const toPayment = (p: RzpPayment): ProviderPayment => ({
  id: p.id, orderId: p.order_id, status: p.status, amountPaise: p.amount, currency: p.currency,
  method: p.method ?? null, errorCode: p.error_code ?? null, errorDescription: p.error_description ?? null,
});

export const razorpay: PaymentProvider = {
  name: "razorpay",
  async createOrder({ amountPaise, currency, receipt, notes }) {
    const o = await call<{ id: string; amount: number; currency: string; receipt: string }>("/orders", {
      method: "POST",
      body: JSON.stringify({ amount: amountPaise, currency, receipt, notes, payment_capture: 1 }),
    });
    return { id: o.id, amountPaise: o.amount, currency: o.currency, receipt: o.receipt };
  },
  verifyCheckoutSignature(orderId, paymentId, signature) {
    return safeEqual(hmacHex(env.razorpayKeySecret(), `${orderId}|${paymentId}`), signature);
  },
  async fetchPayment(id) {
    return toPayment(await call<RzpPayment>(`/payments/${encodeURIComponent(id)}`));
  },
  async listOrderPayments(orderId) {
    const r = await call<{ items: RzpPayment[] }>(`/orders/${encodeURIComponent(orderId)}/payments`);
    return r.items.map(toPayment);
  },
  async refund(paymentId, amountPaise) {
    const r = await call<{ id: string; status: string }>(`/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: "POST", body: JSON.stringify({ amount: amountPaise, speed: "normal" }),
    });
    return { id: r.id, status: r.status };
  },
};
