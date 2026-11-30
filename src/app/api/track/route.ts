import { z } from "zod";
import { handler, json, readJson } from "@/lib/http";
import { orderFromToken } from "@/lib/tracking";
import { getOrderWithDetails, reconcileOrder } from "@/lib/orders";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { loadSettings } from "@/lib/catalog";
import { statusLabel } from "@/lib/order-status";

export const dynamic = "force-dynamic";

const body = z.object({ token: z.string().max(80), refresh: z.boolean().optional() });

/** Customer order view. Requires the private token (sent in the body, never in a URL). */
export const POST = handler(async (req: Request) => {
  const ip = clientIp(req.headers);
  const rl = await rateLimit("track", ip, 60, 60);
  if (!rl.ok) return json({ error: "Too many requests" }, 429, { "Retry-After": String(rl.retryAfter) });
  const b = body.parse(await readJson(req));
  let order = await orderFromToken(b.token);
  if (!order) {
    // Failed lookups are limited much more tightly to make token guessing impractical.
    const miss = await rateLimit("track-miss", ip, 20, 3600);
    if (!miss.ok) return json({ error: "Too many requests" }, 429, { "Retry-After": String(miss.retryAfter) });
    return json({ error: "We couldn't find that order. Please use the link from your confirmation email." }, 404);
  }
  if (b.refresh && order.status === "PENDING_PAYMENT") {
    const rr = await rateLimit("track-refresh", order.id, 10, 60);
    if (rr.ok) { try { await reconcileOrder(order); } catch { /* provider unreachable — show current state */ } }
  }
  const d = (await getOrderWithDetails({ id: order.id }))!;
  order = d.order;
  const settings = await loadSettings();
  const addr = order.address;
  return json({
    ref: order.ref, status: order.status, statusLabel: statusLabel(order.status, order.fulfillment), fulfillment: order.fulfillment,
    customerFirstName: order.customerName.split(" ")[0],
    promisedLabel: order.promisedLabel, estimatedAt: order.estimatedAt, createdAt: order.createdAt, paidAt: order.paidAt,
    items: d.items.map((i) => ({ name: i.productName, variant: i.variantLabel, modifiers: i.modifiers.map((m) => m.label), quantity: i.quantity, lineTotalPaise: i.lineTotalPaise })),
    subtotalPaise: order.subtotalPaise, taxPaise: order.taxPaise, taxMode: order.taxMode, deliveryFeePaise: order.deliveryFeePaise, totalPaise: order.totalPaise,
    destination: addr ? `${addr.city}, ${addr.state} ${addr.pincode}` : null,
    pickup: order.fulfillment === "PICKUP" ? { addressLines: settings.pickup.addressLines, instructions: settings.pickup.instructions } : null,
    events: d.events.filter((e) => e.visibleToCustomer).map((e) => ({
      id: e.id, at: e.createdAt, message: e.message, status: e.status, type: e.type,
      by: e.actor.startsWith("staff:") ? "Ammima's kitchen" : e.actor === "provider" ? "Payment provider" : e.actor === "customer" ? "You" : "System",
    })),
    contact: { phone: settings.business.phone, whatsapp: settings.business.whatsapp, email: settings.business.email },
  }, 200, { "Referrer-Policy": "no-referrer" });
});
