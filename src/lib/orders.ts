import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { q, tx, type Query } from "./db";
import { buildQuote, CartLinesSchema } from "./quote";
import { getSettings } from "./settings";
import { createRazorpayOrder, razorpayConfigured } from "./razorpay";
import { INDIAN_STATES, PHONE_RE, PIN_RE } from "./pricing";

export const CheckoutSchema = z.object({
  idempotencyKey: z.string().uuid(),
  lines: CartLinesSchema.min(1, "Your cart is empty."),
  couponCode: z.string().max(40).optional().nullable(),
  paymentMethod: z.enum(["razorpay", "cod"]),
  customer: z.object({
    name: z.string().trim().min(2, "Enter your full name.").max(80),
    phone: z.string().trim().regex(PHONE_RE, "Enter a 10-digit Indian mobile number."),
    email: z.string().trim().email("Enter a valid email address.").max(120),
  }),
  address: z.object({
    line1: z.string().trim().min(1, "Enter your house or flat number.").max(120),
    line2: z.string().trim().min(3, "Enter your street address.").max(200),
    landmark: z.string().trim().max(120).default(""),
    city: z.string().trim().min(2, "Enter your city.").max(80),
    state: z.string().refine((s) => INDIAN_STATES.includes(s), "Choose your state."),
    pincode: z.string().trim().regex(PIN_RE, "Enter a valid 6-digit PIN code."),
  }),
});
export type CheckoutInput = z.infer<typeof CheckoutSchema>;

export type OrderItem = {
  variantId: number;
  productId: number;
  slug: string;
  name: string;
  size: string;
  grams: number;
  qty: number;
  unitPaise: number;
  linePaise: number;
  freeGrams: number;
};

export type OrderEvent = { at: string; status: string; note?: string };

function newOrderId() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rand = [...randomBytes(5)].map((b) => alphabet[b % alphabet.length]).join("");
  return `AM${ymd}-${rand}`;
}

export class CheckoutError extends Error {}

async function applyStock(qx: Query, items: OrderItem[]) {
  for (const i of items) {
    const rows = await qx("UPDATE variants SET stock = stock - $2 WHERE id = $1 AND stock >= $2 RETURNING id", [i.variantId, i.qty]);
    if (!rows.length) return `${i.name} (${i.size}) no longer has enough stock.`;
  }
  return null;
}

async function useCoupon(qx: Query, code: string | null) {
  if (!code) return;
  await qx("UPDATE coupons SET used = used + 1 WHERE upper(code) = $1 AND (max_uses IS NULL OR used < max_uses)", [code]);
}

export type CheckoutResult =
  | { kind: "cod"; orderId: string }
  | { kind: "razorpay"; orderId: string; razorpayOrderId: string; amount: number; keyId: string }
  | { kind: "existing"; orderId: string; paid: boolean };

export async function createOrder(input: CheckoutInput): Promise<CheckoutResult> {
  const [existing] = await q<{ id: string; payment_status: string; payment_method: string; razorpay_order_id: string | null; total_paise: number }>(
    "SELECT id, payment_status, payment_method, razorpay_order_id, total_paise FROM orders WHERE idempotency_key = $1",
    [input.idempotencyKey],
  );
  if (existing) {
    if (existing.payment_method === "razorpay" && existing.payment_status === "pending" && existing.razorpay_order_id) {
      return { kind: "razorpay", orderId: existing.id, razorpayOrderId: existing.razorpay_order_id, amount: existing.total_paise, keyId: process.env.RAZORPAY_KEY_ID! };
    }
    return { kind: "existing", orderId: existing.id, paid: existing.payment_status === "paid" || existing.payment_status === "cod" };
  }

  const settings = await getSettings();
  const quote = await buildQuote({ lines: input.lines, couponCode: input.couponCode });
  if (!quote.ok) throw new CheckoutError(quote.lines.find((l) => l.problem)?.problem ?? "Some items in your cart need attention.");
  if (input.couponCode && !quote.coupon?.applied) throw new CheckoutError(quote.coupon?.message ?? "This code isn't valid.");

  if (input.paymentMethod === "cod") {
    if (!settings.payments.codEnabled) throw new CheckoutError("Cash on Delivery isn't available right now.");
    if (settings.payments.codMaxPaise != null && quote.totalPaise > settings.payments.codMaxPaise)
      throw new CheckoutError("This order is above the Cash on Delivery limit. Please pay online.");
  } else if (!razorpayConfigured()) {
    throw new CheckoutError("Online payment isn't set up yet. Please contact us to place your order.");
  }

  const items: OrderItem[] = quote.lines.map((l) => ({
    variantId: l.variantId, productId: l.productId, slug: l.slug, name: l.name, size: l.size, grams: l.grams,
    qty: l.qty, unitPaise: l.unitPaise!, linePaise: l.linePaise, freeGrams: l.freeGrams,
  }));
  const orderId = newOrderId();
  const couponCode = quote.coupon?.applied ? quote.coupon.code : null;
  const isCod = input.paymentMethod === "cod";
  const now = new Date().toISOString();

  await tx(async (qx) => {
    const [cust] = await qx<{ id: number }>(
      `INSERT INTO customers (phone, name, email) VALUES ($1,$2,$3)
       ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email RETURNING id`,
      [input.customer.phone, input.customer.name, input.customer.email],
    );
    if (isCod) {
      const problem = await applyStock(qx, items);
      if (problem) throw new CheckoutError(problem);
      await useCoupon(qx, couponCode);
    }
    await qx(
      `INSERT INTO orders (id, idempotency_key, customer_id, name, phone, email, address, items, subtotal_paise, discount_paise,
         shipping_paise, total_paise, coupon_code, payment_method, payment_status, status, stock_applied, events)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        orderId, input.idempotencyKey, cust.id, input.customer.name, input.customer.phone, input.customer.email,
        JSON.stringify(input.address), JSON.stringify(items), quote.subtotalPaise, quote.discountPaise, quote.shippingPaise,
        quote.totalPaise, couponCode, input.paymentMethod, isCod ? "cod" : "pending", isCod ? "placed" : "awaiting_payment",
        isCod, JSON.stringify([{ at: now, status: isCod ? "placed" : "awaiting_payment" }]),
      ],
    );
  });

  if (isCod) return { kind: "cod", orderId };

  try {
    const rp = await createRazorpayOrder(quote.totalPaise, orderId, { order_id: orderId });
    await q("UPDATE orders SET razorpay_order_id = $2, updated_at = now() WHERE id = $1", [orderId, rp.id]);
    return { kind: "razorpay", orderId, razorpayOrderId: rp.id, amount: rp.amount, keyId: process.env.RAZORPAY_KEY_ID! };
  } catch (e) {
    await q("UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE id = $1", [orderId]);
    throw new CheckoutError((e as Error).message);
  }
}

/** Idempotent: safe to call from both the browser callback and the webhook. */
export async function markPaid(razorpayOrderId: string, paymentId: string) {
  return tx(async (qx) => {
    const [o] = await qx<{ id: string; items: OrderItem[]; coupon_code: string | null; events: OrderEvent[] }>(
      `UPDATE orders SET payment_status = 'paid', razorpay_payment_id = $2, status = 'placed', updated_at = now()
       WHERE razorpay_order_id = $1 AND payment_status IN ('pending','failed')
       RETURNING id, items, coupon_code, events`,
      [razorpayOrderId, paymentId],
    );
    if (!o) {
      const [found] = await qx<{ id: string }>("SELECT id FROM orders WHERE razorpay_order_id = $1", [razorpayOrderId]);
      return found?.id ?? null;
    }
    const problem = await applyStock(qx, o.items);
    await useCoupon(qx, o.coupon_code);
    const events = [...o.events, { at: new Date().toISOString(), status: "placed", note: "Payment received" }];
    await qx("UPDATE orders SET stock_applied = $2, needs_attention = $3, events = $4 WHERE id = $1", [
      o.id,
      !problem,
      problem ? `Paid, but stock was short: ${problem} Refund or restock.` : null,
      JSON.stringify(events),
    ]);
    return o.id;
  });
}

export async function markFailed(razorpayOrderId: string) {
  await q("UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE razorpay_order_id = $1 AND payment_status = 'pending'", [
    razorpayOrderId,
  ]);
}

export type PublicOrder = {
  id: string;
  name: string;
  createdAt: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  items: OrderItem[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  totalPaise: number;
  couponCode: string | null;
  address: CheckoutInput["address"];
  courier: string | null;
  awb: string | null;
  trackingUrl: string | null;
  events: OrderEvent[];
};

export async function getOrderForCustomer(id: string, phone: string): Promise<PublicOrder | null> {
  const [o] = await q<Record<string, unknown>>("SELECT * FROM orders WHERE id = $1 AND phone = $2", [id.trim().toUpperCase(), phone.trim()]);
  if (!o) return null;
  return {
    id: o.id as string,
    name: o.name as string,
    createdAt: new Date(o.created_at as string).toISOString(),
    status: o.status as string,
    paymentStatus: o.payment_status as string,
    paymentMethod: o.payment_method as string,
    items: o.items as OrderItem[],
    subtotalPaise: o.subtotal_paise as number,
    discountPaise: o.discount_paise as number,
    shippingPaise: o.shipping_paise as number,
    totalPaise: o.total_paise as number,
    couponCode: (o.coupon_code as string) ?? null,
    address: o.address as CheckoutInput["address"],
    courier: (o.courier as string) ?? null,
    awb: (o.awb as string) ?? null,
    trackingUrl: (o.tracking_url as string) ?? null,
    events: (o.events as OrderEvent[]) ?? [],
  };
}

export { ORDER_STATUSES, STATUS_LABEL } from "./pricing";
