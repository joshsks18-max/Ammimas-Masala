// Guest checkout: validate, price on the server, reserve stock atomically, create the
// provider order. Safe to retry with the same checkoutKey.
import { Prisma, type Order } from "@prisma/client";
import { z } from "zod";
import { db } from "../db";
import { encrypt, decrypt } from "../crypto";
import { loadVariants, getSettings } from "../catalog";
import { priceCart, cartSchema, type CartQuote } from "../pricing";
import { matchZone, zoneFee, stateHint } from "../pincode";
import { pickupSlots, deliveryWindow, formatISTDate } from "../hours";
import { hoursConfig, storeStatus } from "../store";
import { orderRef, randomToken, sha256 } from "../tokens";
import { paymentProvider } from "../payments";
import { log } from "../log";
import { expireReservations } from "./maintenance";

const phoneRe = /^(\+91[ -]?)?[6-9]\d{9}$/;
const text = (max: number) => z.string().trim().max(max);

export const checkoutSchema = z
  .object({
    checkoutKey: z.string().uuid(),
    cart: cartSchema.min(1, "Your cart is empty"),
    fulfillment: z.enum(["PICKUP", "DELIVERY"]),
    customerName: text(80).min(2, "Please enter your name"),
    phone: z.string().trim().transform((s) => s.replace(/[\s-]/g, "")).pipe(z.string().regex(phoneRe, "Enter a 10-digit Indian mobile number")),
    email: z.string().trim().toLowerCase().max(120).email("Enter a valid email for your receipt"),
    addressLine1: text(120).optional(),
    addressLine2: text(120).optional(),
    landmark: text(80).optional(),
    city: text(60).optional(),
    state: text(60).optional(),
    pincode: z.string().trim().optional(),
    pickupSlot: z.string().datetime().optional(),
    notes: text(300).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.fulfillment === "DELIVERY") {
      if (!v.addressLine1 || v.addressLine1.length < 5) ctx.addIssue({ code: "custom", path: ["addressLine1"], message: "Enter your house / flat and street" });
      if (!v.city || v.city.length < 2) ctx.addIssue({ code: "custom", path: ["city"], message: "Enter your city" });
      if (!v.state || v.state.length < 2) ctx.addIssue({ code: "custom", path: ["state"], message: "Enter your state" });
      if (!v.pincode) ctx.addIssue({ code: "custom", path: ["pincode"], message: "Enter your 6-digit PIN code" });
    } else if (!v.pickupSlot) ctx.addIssue({ code: "custom", path: ["pickupSlot"], message: "Choose a collection time" });
  });
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export type CheckoutResult =
  | { ok: true; token: string; payUrl: string; orderRef: string }
  | { ok: false; code: "STORE_CLOSED" | "CART_PROBLEM" | "FULFILLMENT" | "PAYMENT_UNAVAILABLE" | "STALE_CHECKOUT"; message: string; field?: string; quote?: CartQuote };

class SoldOutDuringReserve extends Error {
  constructor(public variantId: string) {
    super("sold out");
  }
}

export interface FulfillmentQuote {
  feePaise: number;
  zoneName: string | null;
  promisedAt: Date | null;
  promisedNote: string;
  pickupSlotStart: Date | null;
}

/** Validate fulfilment against service area / pickup slots and compute the fee. Shared by quote + checkout. */
export async function quoteFulfillment(
  input: { fulfillment: "PICKUP" | "DELIVERY"; pincode?: string; pickupSlot?: string },
  subtotalPaise: number,
): Promise<{ ok: true; q: FulfillmentQuote } | { ok: false; field: string; message: string }> {
  const s = await getSettings();
  const cfg = await hoursConfig();
  if (input.fulfillment === "PICKUP") {
    if (!s.pickupEnabled) return { ok: false, field: "fulfillment", message: "Pickup is not available right now." };
    const slots = pickupSlots(cfg);
    const chosen = slots.find((x) => x.start.toISOString() === (input.pickupSlot ? new Date(input.pickupSlot).toISOString() : ""));
    if (!chosen) return { ok: false, field: "pickupSlot", message: "That collection time is no longer available. Please choose another." };
    return { ok: true, q: { feePaise: 0, zoneName: null, promisedAt: chosen.start, promisedNote: `Collect ${chosen.label}`, pickupSlotStart: chosen.start } };
  }
  if (!s.deliveryEnabled) return { ok: false, field: "fulfillment", message: "Delivery is paused right now." };
  const zones = await db.deliveryZone.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  const m = matchZone(input.pincode ?? "", zones);
  if (!m.ok) {
    const msg = { INVALID_PIN: "Enter a valid 6-digit Indian PIN code.", APS_PIN: "We can't ship to Army Post Office (APS) PIN codes yet.", NOT_SERVICEABLE: "Sorry, we don't deliver to this PIN code yet." }[m.reason];
    return { ok: false, field: "pincode", message: msg };
  }
  const w = deliveryWindow(cfg, m.zone.etaDaysMin, m.zone.etaDaysMax);
  return {
    ok: true,
    q: {
      feePaise: zoneFee(m.zone, subtotalPaise),
      zoneName: m.zone.name,
      promisedAt: w.to,
      promisedNote: `Dispatch ${formatISTDate(w.dispatch)} · arrives ${formatISTDate(w.from)}–${formatISTDate(w.to)}`,
      pickupSlotStart: null,
    },
  };
}

export async function createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  // Retry of the same checkout attempt → same order (no duplicate reservation or provider order).
  const existing = await db.order.findUnique({ where: { checkoutKey: input.checkoutKey }, include: { payments: true } });
  if (existing) return resumeExisting(existing);

  const status = await storeStatus();
  if (!status.canOrder) return { ok: false, code: "STORE_CLOSED", message: status.reason! };

  await expireReservations();

  const variants = await loadVariants(input.cart.map((l) => l.variantId));
  const quote = priceCart(input.cart, variants);
  if (quote.hasProblems) return { ok: false, code: "CART_PROBLEM", message: "Some items in your cart need attention.", quote };

  const f = await quoteFulfillment(input, quote.subtotalPaise);
  if (!f.ok) return { ok: false, code: "FULFILLMENT", message: f.message, field: f.field };

  const settings = await getSettings();
  const token = randomToken();
  const total = quote.subtotalPaise + f.q.feePaise;
  let order: Order;
  try {
    order = await db.$transaction(async (tx) => {
      // Atomic conditional decrement: two buyers of the last unit cannot both succeed.
      const perVariant = new Map<string, number>();
      for (const l of quote.lines) perVariant.set(l.variantId, (perVariant.get(l.variantId) ?? 0) + l.quantity);
      for (const [variantId, qty] of perVariant) {
        const v = variants.get(variantId)!;
        if (v.stockQty === null) continue;
        const n = await tx.$executeRaw`UPDATE "ProductVariant" SET "stockQty" = "stockQty" - ${qty}
          WHERE id = ${variantId} AND "stockQty" >= ${qty} AND "soldOut" = false AND active = true`;
        if (n !== 1) throw new SoldOutDuringReserve(variantId);
      }
      let ref = orderRef();
      while (await tx.order.findUnique({ where: { ref }, select: { id: true } })) ref = orderRef();
      return tx.order.create({
        data: {
          ref,
          checkoutKey: input.checkoutKey,
          fulfillment: input.fulfillment,
          customerName: input.customerName,
          phone: input.phone,
          email: input.email,
          ...(input.fulfillment === "DELIVERY"
            ? { addressLine1: input.addressLine1, addressLine2: input.addressLine2 || null, landmark: input.landmark || null, city: input.city, state: input.state, pincode: input.pincode, deliveryZoneName: f.q.zoneName }
            : {}),
          pickupSlotStart: f.q.pickupSlotStart,
          promisedAt: f.q.promisedAt,
          promisedNote: f.q.promisedNote,
          notes: input.notes || null,
          subtotalPaise: quote.subtotalPaise,
          modifiersPaise: quote.modifiersPaise,
          deliveryFeePaise: f.q.feePaise,
          taxIncludedPaise: quote.taxIncludedPaise,
          totalPaise: total,
          trackingTokenHash: sha256(token),
          trackingTokenEnc: encrypt(token),
          reservationExpiresAt: new Date(Date.now() + settings.reservationMinutes * 60000),
          items: {
            create: quote.lines.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              productName: l.productName,
              variantLabel: l.variantLabel,
              unitPricePaise: l.unitPricePaise,
              modifiers: l.modifiers,
              quantity: l.quantity,
              lineTotalPaise: l.lineTotalPaise,
              taxRateBps: l.taxRateBps,
            })),
          },
          events: { create: { type: "CREATED", status: "PENDING_PAYMENT", message: "Order created — waiting for payment.", source: "CUSTOMER" } },
        },
      });
    });
  } catch (e) {
    if (e instanceof SoldOutDuringReserve) {
      // Someone else just bought the last unit. Re-price so the customer sees exactly which item.
      const fresh = priceCart(input.cart, await loadVariants(input.cart.map((l) => l.variantId)));
      return { ok: false, code: "CART_PROBLEM", message: "An item in your cart just sold out.", quote: fresh };
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await db.order.findUnique({ where: { checkoutKey: input.checkoutKey }, include: { payments: true } });
      if (again) return resumeExisting(again);
    }
    throw e;
  }
  log.info("order created", { ref: order.ref, total });
  return attachPayment(order, token);
}

async function resumeExisting(order: Order & { payments: { id: string }[] }): Promise<CheckoutResult> {
  const token = decrypt(order.trackingTokenEnc);
  // Expired attempt: tell the client to start a fresh checkout (new key) instead of looping.
  if (order.status === "EXPIRED") return { ok: false, code: "STALE_CHECKOUT", message: "Your previous checkout timed out. Starting a new one." };
  // Already paid: never create a second charge — send the customer to their order.
  if (order.status !== "PENDING_PAYMENT") return { ok: true, token, payUrl: `/order/${token}`, orderRef: order.ref };
  if (order.reservationExpiresAt.getTime() < Date.now() + 2 * 60000) return { ok: false, code: "STALE_CHECKOUT", message: "Your previous checkout timed out. Starting a new one." };
  if (order.payments.length) return { ok: true, token, payUrl: `/pay/${token}`, orderRef: order.ref };
  return attachPayment(order, token);
}

async function attachPayment(order: Order, token: string): Promise<CheckoutResult> {
  const provider = paymentProvider();
  try {
    const po = await provider.createOrder({
      amountPaise: order.totalPaise,
      currency: "INR",
      receipt: order.ref,
      notes: { order_ref: order.ref },
    });
    if (po.amount !== order.totalPaise || po.currency !== "INR") throw new Error("Provider order amount mismatch");
    await db.payment.create({ data: { orderId: order.id, provider: provider.name, providerOrderId: po.id, amountPaise: po.amount, currency: po.currency } });
  } catch (e) {
    log.error("provider order create failed", { ref: order.ref, err: String(e) });
    return { ok: false, code: "PAYMENT_UNAVAILABLE", message: "We couldn't reach the payment service. Your cart is saved — please try again in a moment." };
  }
  return { ok: true, token, payUrl: `/pay/${token}`, orderRef: order.ref };
}

export { stateHint };
