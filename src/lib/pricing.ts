/**
 * Server-authoritative pricing. The browser only ever sends product/variant/option IDs and quantities;
 * every rupee shown at checkout and charged is computed here from database values.
 */
import type { Allergens, ModifierSnapshot } from "@/db/schema";
import type { Settings } from "./settings";

export type CatalogOption = { id: number; label: string; pricePaise: number; isDefault: boolean; isAvailable: boolean };
export type CatalogGroup = { id: number; key: string; name: string; minSelect: number; maxSelect: number; options: CatalogOption[] };
export type CatalogVariant = { id: number; label: string; grams: number; bonusGrams: number; pricePaise: number; stock: number | null; isAvailable: boolean };
export type CatalogProduct = {
  id: number; slug: string; categorySlug: string; categoryName: string; name: string; tagline: string; description: string;
  image: string; imageAlt: string; ingredients: string | null; allergens: Allergens; storage: string | null; bestWith: string | null;
  isSignature: boolean; isAvailable: boolean; taxRateBps: number; approval: string;
  variants: CatalogVariant[]; groups: CatalogGroup[];
};

export type CartLineInput = { productId: number; variantId: number; optionIds: number[]; quantity: number; lineKey?: string };

export type LineIssue = { lineKey: string; code: "SOLD_OUT" | "NOT_FOUND" | "INVALID_OPTIONS" | "INSUFFICIENT_STOCK" | "INVALID_QUANTITY"; message: string; available?: number };

export type PricedLine = {
  lineKey: string; productId: number; variantId: number; productName: string; variantLabel: string;
  modifiers: (ModifierSnapshot & { id: number })[]; quantity: number; unitPricePaise: number; lineTotalPaise: number;
  taxRateBps: number; taxPaise: number; stockTracked: boolean;
};

export type Quote = {
  lines: PricedLine[]; issues: LineIssue[];
  subtotalPaise: number; taxPaise: number; taxMode: Settings["tax"]["mode"]; taxLabel: string;
  deliveryFeePaise: number; totalPaise: number; currency: "INR";
};

export const MAX_QTY_PER_LINE = 20;
export const MAX_LINES = 30;

export function lineKeyOf(l: Pick<CartLineInput, "productId" | "variantId" | "optionIds">) {
  return `${l.productId}:${l.variantId}:${[...l.optionIds].sort((a, b) => a - b).join(",")}`;
}

/** Tax on a tax-inclusive amount, rounded to the nearest paisa. */
export function inclusiveTax(amountPaise: number, bps: number) {
  return amountPaise - Math.round((amountPaise * 10_000) / (10_000 + bps));
}
export function exclusiveTax(amountPaise: number, bps: number) {
  return Math.round((amountPaise * bps) / 10_000);
}

export function priceCart(
  catalog: CatalogProduct[], input: CartLineInput[], tax: Settings["tax"], deliveryFeePaise = 0,
): Quote {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const issues: LineIssue[] = [];
  const lines: PricedLine[] = [];
  // Merge duplicates so stock checks see the true requested quantity.
  const merged = new Map<string, CartLineInput>();
  for (const l of input.slice(0, MAX_LINES)) {
    const k = lineKeyOf(l);
    const prev = merged.get(k);
    merged.set(k, { ...l, lineKey: l.lineKey ?? k, quantity: (prev?.quantity ?? 0) + l.quantity });
  }
  const requestedPerVariant = new Map<number, number>();
  for (const l of merged.values()) requestedPerVariant.set(l.variantId, (requestedPerVariant.get(l.variantId) ?? 0) + l.quantity);

  for (const l of merged.values()) {
    const key = l.lineKey!;
    const p = byId.get(l.productId);
    const v = p?.variants.find((x) => x.id === l.variantId);
    if (!p || !v) { issues.push({ lineKey: key, code: "NOT_FOUND", message: "This item is no longer on the menu." }); continue; }
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > MAX_QTY_PER_LINE) {
      issues.push({ lineKey: key, code: "INVALID_QUANTITY", message: `Quantity must be between 1 and ${MAX_QTY_PER_LINE}.` }); continue;
    }
    if (!p.isAvailable || !v.isAvailable || v.stock === 0) {
      issues.push({ lineKey: key, code: "SOLD_OUT", message: `${p.name} (${v.label}) is sold out.`, available: 0 }); continue;
    }
    const wanted = requestedPerVariant.get(v.id) ?? l.quantity;
    if (v.stock !== null && wanted > v.stock) {
      issues.push({ lineKey: key, code: "INSUFFICIENT_STOCK", message: `Only ${v.stock} × ${p.name} (${v.label}) left.`, available: v.stock }); continue;
    }
    // Validate modifiers against the product's groups.
    const chosen: PricedLine["modifiers"] = [];
    let bad = false;
    const optionIds = new Set(l.optionIds);
    for (const g of p.groups) {
      const sel = g.options.filter((o) => optionIds.has(o.id));
      sel.forEach((o) => optionIds.delete(o.id));
      if (sel.length < g.minSelect || sel.length > g.maxSelect || sel.some((o) => !o.isAvailable)) bad = true;
      for (const o of sel) chosen.push({ id: o.id, group: g.name, label: o.label, pricePaise: o.pricePaise });
    }
    if (optionIds.size > 0) bad = true; // options that don't belong to this product
    if (bad) { issues.push({ lineKey: key, code: "INVALID_OPTIONS", message: `Please re-select the options for ${p.name}.` }); continue; }

    const unit = v.pricePaise + chosen.reduce((s, m) => s + m.pricePaise, 0);
    const lineTotal = unit * l.quantity;
    const taxPaise = tax.mode === "inclusive" ? inclusiveTax(lineTotal, p.taxRateBps)
      : tax.mode === "exclusive" ? exclusiveTax(lineTotal, p.taxRateBps) : 0;
    lines.push({
      lineKey: key, productId: p.id, variantId: v.id, productName: p.name, variantLabel: v.label,
      modifiers: chosen, quantity: l.quantity, unitPricePaise: unit, lineTotalPaise: lineTotal,
      taxRateBps: tax.mode === "none" ? 0 : p.taxRateBps, taxPaise, stockTracked: v.stock !== null,
    });
  }
  const subtotalPaise = lines.reduce((s, l) => s + l.lineTotalPaise, 0);
  const taxPaise = lines.reduce((s, l) => s + l.taxPaise, 0);
  const totalPaise = subtotalPaise + (tax.mode === "exclusive" ? taxPaise : 0) + deliveryFeePaise;
  return {
    lines, issues, subtotalPaise, taxPaise, taxMode: tax.mode, taxLabel: tax.label,
    deliveryFeePaise, totalPaise, currency: "INR",
  };
}
