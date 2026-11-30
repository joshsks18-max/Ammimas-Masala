import "server-only";
import { and, desc, gte, inArray, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { KITCHEN_VISIBLE, statusLabel } from "./order-status";

/** Orders visible to the kitchen: paid and later (never PENDING_PAYMENT/EXPIRED). */
export async function kitchenOrders() {
  const since = new Date(Date.now() - 7 * 86_400_000);
  const orders = await db.select().from(schema.orders)
    .where(and(inArray(schema.orders.status, KITCHEN_VISIBLE), or(gte(schema.orders.createdAt, since), inArray(schema.orders.status, ["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"]))))
    .orderBy(desc(schema.orders.paidAt)).limit(200);
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const [items, events] = await Promise.all([
    db.select().from(schema.orderItems).where(inArray(schema.orderItems.orderId, ids)),
    db.select().from(schema.orderEvents).where(inArray(schema.orderEvents.orderId, ids)),
  ]);
  return orders.map((o) => ({
    id: o.id, ref: o.ref, status: o.status, statusLabel: statusLabel(o.status, o.fulfillment), fulfillment: o.fulfillment,
    customerName: o.customerName, customerPhone: o.customerPhone, address: o.address, notes: o.notes,
    promisedAt: o.promisedAt, promisedLabel: o.promisedLabel, estimatedAt: o.estimatedAt, paidAt: o.paidAt, totalPaise: o.totalPaise,
    items: items.filter((i) => i.orderId === o.id).map((i) => ({ name: i.productName, variant: i.variantLabel, modifiers: i.modifiers.map((m) => m.label), quantity: i.quantity })),
    issues: events.filter((e) => e.orderId === o.id && e.type === "customer_issue").map((e) => ({ at: e.createdAt, message: e.message })),
    timeline: events.filter((e) => e.orderId === o.id).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id)
      .map((e) => ({ at: e.createdAt, message: e.message, actor: e.actor })),
  }));
}
export type KitchenOrder = Awaited<ReturnType<typeof kitchenOrders>>[number];
