import { checkoutSchema } from "@/lib/checkout-schema";
import { createCheckout } from "@/lib/orders";
import { handler, json, readJson, sameOrigin } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/**
 * Guest checkout. Validates everything server-side, re-prices the cart, reserves stock atomically and creates
 * the payment-provider order. Safe to retry with the same idempotencyKey.
 */
export const POST = handler(async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Invalid origin" }, 403);
  const rl = await rateLimit("checkout", clientIp(req.headers), 15, 60);
  if (!rl.ok) return json({ error: "Too many checkout attempts. Please wait a minute." }, 429, { "Retry-After": String(rl.retryAfter) });
  const input = checkoutSchema.parse(await readJson(req));
  const result = await createCheckout(input);
  if (result.ok) return json(result);
  const status = result.code === "ITEMS_UNAVAILABLE" || result.code === "TOTAL_CHANGED" || result.code === "KEY_REUSED" ? 409
    : result.code === "PAYMENT_UNAVAILABLE" ? 503 : result.code === "CLOSED" ? 423 : 422;
  return json(result, status);
});
