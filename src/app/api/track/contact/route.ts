import { z } from "zod";
import { db, schema } from "@/db";
import { handler, json, readJson, sameOrigin } from "@/lib/http";
import { orderFromToken } from "@/lib/tracking";
import { rateLimit } from "@/lib/ratelimit";
import { raiseAlert } from "@/lib/alerts";

export const dynamic = "force-dynamic";

const body = z.object({
  token: z.string().max(80),
  reason: z.enum(["late", "incorrect", "missing", "other"]),
  message: z.string().trim().min(5).max(800),
});
const REASONS = { late: "Order is late", incorrect: "Order is incorrect", missing: "Item missing", other: "Other" } as const;

/** "Report a problem" from the tracking page. Logged on the order timeline and raised to staff. */
export const POST = handler(async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Invalid origin" }, 403);
  const b = body.parse(await readJson(req));
  const order = await orderFromToken(b.token);
  if (!order) return json({ error: "Order not found" }, 404);
  const rl = await rateLimit("contact", order.id, 5, 3600);
  if (!rl.ok) return json({ error: "We've received your messages — we'll get back to you shortly." }, 429);
  await db.insert(schema.orderEvents).values({
    orderId: order.id, type: "customer_issue", message: `${REASONS[b.reason]}: ${b.message}`, actor: "customer", visibleToCustomer: true,
  });
  await raiseAlert({ kind: "customer_reported_problem", severity: "warning", dedupeKey: `issue:${order.id}:${Date.now()}`, orderId: order.id,
    message: `Customer reported a problem on order ${order.ref}: ${REASONS[b.reason]}. See the order in the dashboard.` });
  return json({ ok: true });
});
