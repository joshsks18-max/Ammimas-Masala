// Browser return from Razorpay Checkout (redirect mode) or the local test gateway.
// We verify the checkout signature, then ask the provider server-to-server for the payment —
// the browser's word alone never releases an order.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { decrypt } from "@/lib/crypto";
import { log } from "@/lib/log";
import { paymentProvider } from "@/lib/payments";
import { verifyCheckoutSignature } from "@/lib/payments/signature";
import { processProviderPayment } from "@/lib/orders/payment";

export async function POST(req: Request) {
  const form = await req.formData();
  const get = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string).slice(0, 200) : "");
  let orderId = get("razorpay_order_id");
  const paymentId = get("razorpay_payment_id");
  const signature = get("razorpay_signature");
  if (!orderId) {
    // Failure redirect posts error[metadata] = {"order_id": ..., "payment_id": ...}
    try {
      orderId = JSON.parse(get("error[metadata]") || "{}").order_id ?? "";
    } catch {
      orderId = "";
    }
  }
  const pay = orderId ? await db.payment.findUnique({ where: { providerOrderId: orderId }, include: { order: true } }) : null;
  if (!pay) return NextResponse.redirect(new URL("/cart?payment=unknown", env().APP_URL), 303);
  const token = decrypt(pay.order.trackingTokenEnc);
  const dest = new URL(`/order/${token}`, env().APP_URL);

  try {
    if (paymentId && signature) {
      if (!verifyCheckoutSignature(orderId, paymentId, signature, env().RAZORPAY_KEY_SECRET)) {
        log.warn("checkout signature mismatch");
      } else {
        const p = await paymentProvider().fetchPayment(paymentId);
        await processProviderPayment(p, "callback");
      }
    } else {
      // Declined or cancelled: confirm with the provider rather than trusting the form.
      const list = await paymentProvider().listOrderPayments(orderId);
      const last = list.at(-1);
      if (last) await processProviderPayment(last, "callback");
      dest.searchParams.set("payment", "failed");
    }
  } catch (e) {
    log.error("callback processing failed; webhook/reconcile will finish", { err: String(e) });
  }
  return NextResponse.redirect(dest, 303);
}
