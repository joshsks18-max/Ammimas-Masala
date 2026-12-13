import type { FulfillmentMethod, OrderStatus } from "@prisma/client";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Awaiting payment",
  EXPIRED: "Payment not completed",
  PAID: "Order received",
  ACCEPTED: "Accepted by the kitchen",
  PACKING: "Being prepared & packed",
  READY_FOR_PICKUP: "Ready for pickup",
  OUT_FOR_DELIVERY: "Out for delivery",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REFUND_PENDING: "Refund in progress",
  REFUNDED: "Refunded",
};

export const KITCHEN_STATUSES: OrderStatus[] = ["PAID", "ACCEPTED", "PACKING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"];

export function completedLabel(f: FulfillmentMethod) {
  return f === "PICKUP" ? "Collected" : "Delivered";
}

/** Next forward status a staff member may move an order to. */
export function nextStatus(status: OrderStatus, f: FulfillmentMethod): OrderStatus | null {
  switch (status) {
    case "PAID": return "ACCEPTED";
    case "ACCEPTED": return "PACKING";
    case "PACKING": return f === "PICKUP" ? "READY_FOR_PICKUP" : "OUT_FOR_DELIVERY";
    case "READY_FOR_PICKUP":
    case "OUT_FOR_DELIVERY": return "COMPLETED";
    default: return null;
  }
}

export function customerTimeline(f: FulfillmentMethod): OrderStatus[] {
  return ["PAID", "ACCEPTED", "PACKING", f === "PICKUP" ? "READY_FOR_PICKUP" : "OUT_FOR_DELIVERY", "COMPLETED"];
}

export function statusLabel(s: OrderStatus, f: FulfillmentMethod) {
  return s === "COMPLETED" ? completedLabel(f) : STATUS_LABEL[s];
}
