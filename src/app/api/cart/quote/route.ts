import { NextResponse } from "next/server";
import { z } from "zod";
import { cartSchema, priceCart } from "@/lib/pricing";
import { loadVariants } from "@/lib/catalog";
import { quoteFulfillment } from "@/lib/orders/checkout";
import { stateHint } from "@/lib/pincode";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { handleError, readJson, sameOrigin } from "@/lib/http";
import { storeStatus } from "@/lib/store";

const body = z.object({
  cart: cartSchema,
  fulfillment: z.enum(["PICKUP", "DELIVERY"]).optional(),
  pincode: z.string().max(10).optional(),
  pickupSlot: z.string().max(40).optional(),
});

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Bad origin" }, { status: 403 });
    await rateLimit("quote", clientIp(req.headers), 120, 60);
    const parsed = body.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid cart" }, { status: 400 });
    const { cart, fulfillment, pincode, pickupSlot } = parsed.data;
    const quote = priceCart(cart, await loadVariants(cart.map((l) => l.variantId)));
    let fulfillmentQuote = null;
    let fulfillmentError = null;
    if (fulfillment && (fulfillment === "PICKUP" ? pickupSlot : pincode)) {
      const f = await quoteFulfillment({ fulfillment, pincode, pickupSlot }, quote.subtotalPaise);
      if (f.ok) fulfillmentQuote = { feePaise: f.q.feePaise, zoneName: f.q.zoneName, promisedNote: f.q.promisedNote };
      else fulfillmentError = { field: f.field, message: f.message };
    }
    const status = await storeStatus();
    return NextResponse.json({
      quote,
      fulfillment: fulfillmentQuote,
      fulfillmentError,
      stateHint: pincode && /^\d{6}$/.test(pincode) ? stateHint(pincode) : null,
      totalPaise: quote.subtotalPaise + (fulfillmentQuote?.feePaise ?? 0),
      store: { canOrder: status.canOrder, reason: status.reason },
    });
  } catch (e) {
    return handleError(e);
  }
}
