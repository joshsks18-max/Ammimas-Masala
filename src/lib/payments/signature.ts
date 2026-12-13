// Razorpay signature scheme (also implemented by the local test gateway).
import { createHmac } from "node:crypto";
import { safeEqual } from "../tokens";

export const hmacHex = (secret: string, data: string | Buffer) => createHmac("sha256", secret).update(data).digest("hex");

/** Webhook: X-Razorpay-Signature = HMAC_SHA256(raw request body, webhook secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return safeEqual(hmacHex(secret, rawBody), signature);
}

/** Checkout callback: razorpay_signature = HMAC_SHA256(order_id + "|" + payment_id, key secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(signature)) return false;
  return safeEqual(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}
