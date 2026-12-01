import "server-only";
import { z } from "zod";
import type { Query } from "./db";
import { q as defaultQ } from "./db";
import { getSettings } from "./settings";
import { freeGramsFor } from "./pricing";

export const CartLinesSchema = z
  .array(z.object({ variantId: z.number().int().positive(), qty: z.number().int().min(1).max(50) }))
  .max(30);

export type QuoteLine = {
  variantId: number;
  productId: number;
  slug: string;
  name: string;
  size: string;
  grams: number;
  qty: number;
  unitPaise: number | null;
  linePaise: number;
  freeGrams: number;
  imageId: string | null;
  stock: number;
  problem: string | null;
  upgrade: { variantId: number; size: string } | null;
};

export type Quote = {
  lines: QuoteLine[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  totalPaise: number;
  freeGramsTotal: number;
  coupon: { code: string; message: string; applied: boolean } | null;
  ok: boolean;
};

export async function buildQuote(
  input: { lines: { variantId: number; qty: number }[]; couponCode?: string | null },
  q: Query = defaultQ,
): Promise<Quote> {
  const settings = await getSettings();
  const merged = new Map<number, number>();
  for (const l of input.lines) merged.set(l.variantId, Math.min(50, (merged.get(l.variantId) ?? 0) + l.qty));
  const ids = [...merged.keys()];

  const rows = ids.length
    ? await q<Record<string, unknown>>(
        `SELECT v.*, p.slug, p.name, p.image_id, p.active AS product_active FROM variants v
         JOIN products p ON p.id = v.product_id WHERE v.id = ANY($1::int[])`,
        [ids],
      )
    : [];
  const siblings = rows.length
    ? await q<{ id: number; product_id: number; size: string; price_paise: number | null; stock: number; active: boolean }>(
        "SELECT id, product_id, size, price_paise, stock, active FROM variants WHERE product_id = ANY($1::int[])",
        [rows.map((r) => r.product_id)],
      )
    : [];

  const lines: QuoteLine[] = [];
  for (const id of ids) {
    const r = rows.find((x) => x.id === id);
    const qty = merged.get(id)!;
    if (!r) continue; // variant deleted: silently dropped
    const price = r.price_paise as number | null;
    let problem: string | null = null;
    if (!r.product_active || !r.active) problem = "This item is no longer available.";
    else if (price == null) problem = "Price not set yet. Contact us to order this pack.";
    else if ((r.stock as number) < qty)
      problem = (r.stock as number) === 0 ? "Out of stock." : `Only ${r.stock} left. Reduce the quantity to continue.`;
    const size = r.size as string;
    const eligible = settings.offer.enabled ? siblings.find(
      (s) => s.product_id === r.product_id && s.size === settings.offer.eligibleSize && s.active && s.price_paise != null && s.stock > 0,
    ) : undefined;
    lines.push({
      variantId: id,
      productId: r.product_id as number,
      slug: r.slug as string,
      name: r.name as string,
      size,
      grams: r.grams as number,
      qty,
      unitPaise: price,
      linePaise: price != null ? price * qty : 0,
      freeGrams: freeGramsFor(size, qty, settings.offer),
      imageId: (r.image_id as string) ?? null,
      stock: r.stock as number,
      problem,
      upgrade: eligible && size !== settings.offer.eligibleSize ? { variantId: eligible.id, size: eligible.size } : null,
    });
  }

  const valid = lines.filter((l) => !l.problem);
  const subtotalPaise = valid.reduce((s, l) => s + l.linePaise, 0);

  let discountPaise = 0;
  let coupon: Quote["coupon"] = null;
  const code = input.couponCode?.trim().toUpperCase();
  if (code) {
    const [c] = await q<Record<string, unknown>>("SELECT * FROM coupons WHERE upper(code) = $1", [code]);
    if (!c || !c.active) coupon = { code, applied: false, message: "This code isn't valid." };
    else if (c.expires_at && new Date(c.expires_at as string) < new Date())
      coupon = { code, applied: false, message: "This code has expired." };
    else if (c.max_uses != null && (c.used as number) >= (c.max_uses as number))
      coupon = { code, applied: false, message: "This code has reached its usage limit." };
    else if (subtotalPaise < (c.min_subtotal_paise as number))
      coupon = { code, applied: false, message: `Add items worth ₹${Math.ceil((c.min_subtotal_paise as number) / 100)} or more to use this code.` };
    else {
      discountPaise =
        c.kind === "percent"
          ? Math.floor((subtotalPaise * Math.min(100, c.value as number)) / 100)
          : Math.min(subtotalPaise, c.value as number);
      coupon = { code, applied: true, message: "Code applied." };
    }
  }

  const afterDiscount = subtotalPaise - discountPaise;
  const s = settings.shipping;
  const shippingPaise =
    valid.length === 0 ? 0 : s.freeAbovePaise != null && afterDiscount >= s.freeAbovePaise ? 0 : s.flatFeePaise;

  return {
    lines,
    subtotalPaise,
    discountPaise,
    shippingPaise,
    totalPaise: afterDiscount + shippingPaise,
    freeGramsTotal: valid.reduce((s2, l) => s2 + l.freeGrams, 0),
    coupon,
    ok: lines.length > 0 && lines.every((l) => !l.problem),
  };
}
