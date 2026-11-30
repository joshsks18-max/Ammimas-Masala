import { z } from "zod";
import { handler, json, readJson, sameOrigin } from "@/lib/http";
import { orderFromToken } from "@/lib/tracking";
import { providerByName } from "@/lib/payments";
import { confirmPayment, recordPaymentFailure } from "@/lib/orders";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const body = z.object({
  token: z.string().max(80),
  providerOrderId: z.string().max(80),
  paymentId: z.string().max(80),
  signature: z.string().max(200),
});

/**
 * Called by the browser right after the provider's checkout succeeds. The signature proves the provider issued
 * this payment for this order; we then fetch the payment from the provider to confirm captured status, amount
 * and currency before releasing the order. The webhook does the same independently (whichever is first wins).
 */
export const POST = handler(async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Invalid origin" }, 403);
  const rl = await rateLimit("verify", clientIp(req.headers), 30, 60);
  if (!rl.ok) return json({ error: "Too many requests" }, 429);
  const b = body.parse(await readJson(req));
  const order = await orderFromToken(b.token);
  if (!order || order.providerOrderId !== b.providerOrderId) return json({ error: "Order not found" }, 404);
  const provider = providerByName(order.paymentProvider);
  if (!provider.verifyCheckoutSignature(b.providerOrderId, b.paymentId, b.signature)) {
    return json({ error: "Payment signature could not be verified" }, 400);
  }
  const payment = await provider.fetchPayment(b.paymentId);
  if (payment.orderId !== order.providerOrderId) return json({ error: "Payment does not belong to this order" }, 400);
  if (payment.status === "captured") {
    const outcome = await confirmPayment(payment, "verify");
    return json({ status: outcome === "released" || outcome === "duplicate" ? "paid" : outcome });
  }
  if (payment.status === "failed") { await recordPaymentFailure(payment, "verify"); return json({ status: "failed" }); }
  return json({ status: "pending" });
});
