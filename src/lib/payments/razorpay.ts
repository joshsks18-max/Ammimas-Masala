// Razorpay REST client (Orders + Payments + Refunds APIs). Card data never touches this
// server: customers enter card / RuPay / UPI details inside Razorpay Checkout.
import { env } from "../env";
import type { PaymentProvider, ProviderOrder, ProviderPayment } from "./types";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const e = env();
  const auth = Buffer.from(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch(e.RAZORPAY_API_BASE + path, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { code?: string; description?: string } };
  if (!res.ok) {
    const err = new Error(`Razorpay ${method} ${path.split("/")[1]} failed: ${res.status} ${json.error?.code ?? ""}`);
    (err as Error & { status?: number; code?: string }).status = res.status;
    (err as Error & { code?: string }).code = json.error?.code;
    throw err;
  }
  return json;
}

export const razorpay: PaymentProvider = {
  name: "razorpay",
  get keyId() {
    return env().RAZORPAY_KEY_ID;
  },
  createOrder: ({ amountPaise, currency, receipt, notes }) =>
    call<ProviderOrder>("POST", "/orders", { amount: amountPaise, currency, receipt, notes, partial_payment: false }),
  fetchOrder: (id) => call("GET", `/orders/${encodeURIComponent(id)}`),
  fetchPayment: (id) => call<ProviderPayment>("GET", `/payments/${encodeURIComponent(id)}`),
  listOrderPayments: async (id) => (await call<{ items: ProviderPayment[] }>("GET", `/orders/${encodeURIComponent(id)}/payments`)).items,
  capture: (id, amount, currency) => call<ProviderPayment>("POST", `/payments/${encodeURIComponent(id)}/capture`, { amount, currency }),
  refund: (id, amount, notes) => call<{ id: string }>("POST", `/payments/${encodeURIComponent(id)}/refund`, { amount, speed: "normal", notes }),
  hostedCheckoutUrl: () => null,
};
