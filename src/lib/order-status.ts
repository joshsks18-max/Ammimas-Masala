/** Client-safe order status vocabulary. */
export type OrderStatus =
  | "PENDING_PAYMENT" | "PAID" | "ACCEPTED" | "PREPARING" | "READY_FOR_PICKUP" | "OUT_FOR_DELIVERY"
  | "COMPLETED" | "CANCELLED" | "EXPIRED" | "REFUND_PENDING" | "REFUNDED";
export type Fulfillment = "PICKUP" | "DELIVERY";

export function statusLabel(s: OrderStatus, f: Fulfillment): string {
  switch (s) {
    case "PENDING_PAYMENT": return "Awaiting payment confirmation";
    case "PAID": return "Order received";
    case "ACCEPTED": return "Accepted by the kitchen";
    case "PREPARING": return f === "PICKUP" ? "Being prepared & packed" : "Being prepared & packed for dispatch";
    case "READY_FOR_PICKUP": return "Ready for pickup";
    case "OUT_FOR_DELIVERY": return "Out for delivery";
    case "COMPLETED": return f === "PICKUP" ? "Collected" : "Delivered";
    case "CANCELLED": return "Cancelled";
    case "EXPIRED": return "Payment not completed";
    case "REFUND_PENDING": return "Refund in progress";
    case "REFUNDED": return "Refunded";
  }
}

/** Forward-only kitchen flow per fulfillment type. Staff can only move one step at a time. */
export const FLOW: Record<Fulfillment, OrderStatus[]> = {
  PICKUP: ["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "COMPLETED"],
  DELIVERY: ["PAID", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "COMPLETED"],
};
export function nextStatus(s: OrderStatus, f: Fulfillment): OrderStatus | null {
  const flow = FLOW[f];
  const i = flow.indexOf(s);
  return i >= 0 && i < flow.length - 1 ? flow[i + 1] : null;
}
export const KITCHEN_VISIBLE: OrderStatus[] = ["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"];
