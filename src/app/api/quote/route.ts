import { quoteSchema } from "@/lib/checkout-schema";
import { buildQuote } from "@/lib/orders";
import { handler, json, readJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Server-computed price quote: line totals, modifier charges, tax, delivery fee and availability. */
export const POST = handler(async (req: Request) => {
  const rl = await rateLimit("quote", clientIp(req.headers), 120, 60);
  if (!rl.ok) return json({ error: "Too many requests. Please slow down." }, 429, { "Retry-After": String(rl.retryAfter) });
  const input = quoteSchema.parse(await readJson(req));
  const { quote, delivery, store, slots, settings } = await buildQuote(input);
  return json({
    quote, store, slots,
    delivery: delivery && (delivery.ok
      ? { ok: true, region: delivery.region, zone: delivery.zone.label, feePaise: delivery.feePaise, promisedLabel: delivery.promisedLabel, freeAbovePaise: delivery.zone.freeAbovePaise }
      : { ok: false, error: delivery.error }),
    pickup: settings.pickup.enabled ? { addressLines: settings.pickup.addressLines, instructions: settings.pickup.instructions } : null,
  });
});
