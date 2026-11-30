import "server-only";
import { env } from "../env";
import { hmacHex, safeEqual } from "../crypto";

/** Razorpay webhook signature: hex HMAC-SHA256 of the exact raw request body using the webhook secret. */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  return safeEqual(hmacHex(env.webhookSecret(), rawBody), signature);
}
export function signWebhook(rawBody: string): string {
  return hmacHex(env.webhookSecret(), rawBody);
}

export type WebhookPaymentEntity = {
  id: string; order_id: string; amount: number; currency: string; status: string; method?: string;
  error_code?: string | null; error_description?: string | null;
};
export type WebhookEvent = {
  entity: "event";
  event: string; // payment.captured | payment.authorized | payment.failed | order.paid | refund.processed ...
  payload: { payment?: { entity: WebhookPaymentEntity }; order?: { entity: { id: string; amount: number; currency: string; receipt: string } } };
  created_at: number;
};
