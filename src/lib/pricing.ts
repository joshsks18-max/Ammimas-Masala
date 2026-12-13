// Server-side price calculation. The client never sends prices — only ids and quantities.
import { z } from "zod";
import { includedTax } from "./money";

export const MAX_QTY = 20;
export const MAX_LINES = 30;

export const cartLineSchema = z.object({
  variantId: z.string().min(1).max(40),
  optionIds: z.array(z.string().min(1).max(40)).max(10).default([]),
  quantity: z.number().int().min(1).max(MAX_QTY),
});
export const cartSchema = z.array(cartLineSchema).max(MAX_LINES);
export type CartLineInput = z.infer<typeof cartLineSchema>;

export interface CatalogVariant {
  id: string;
  label: string;
  pricePaise: number;
  stockQty: number | null;
  soldOut: boolean;
  active: boolean;
  product: {
    id: string;
    slug: string;
    name: string;
    imagePath: string;
    imageAlt: string;
    active: boolean;
    taxRateBps: number;
    modifierGroups: { id: string; name: string; minSelect: number; maxSelect: number; options: { id: string; name: string; priceDeltaPaise: number; active: boolean }[] }[];
  };
}

export type LineProblem = "SOLD_OUT" | "UNAVAILABLE" | "INSUFFICIENT_STOCK" | "INVALID_OPTIONS";

export interface PricedLine {
  index: number;
  variantId: string;
  optionIds: string[];
  quantity: number;
  productId: string;
  productSlug: string;
  productName: string;
  variantLabel: string;
  imagePath: string;
  imageAlt: string;
  modifiers: { group: string; name: string; priceDeltaPaise: number }[];
  unitPricePaise: number;
  modifiersPaise: number; // per-unit modifier charge
  lineTotalPaise: number;
  taxRateBps: number;
  taxIncludedPaise: number;
  problem: LineProblem | null;
  available: number | null; // units left when tracked
}

export interface CartQuote {
  lines: PricedLine[];
  subtotalPaise: number; // valid lines only, GST inclusive
  modifiersPaise: number;
  taxIncludedPaise: number;
  hasProblems: boolean;
}

export function priceCart(input: CartLineInput[], variants: Map<string, CatalogVariant>): CartQuote {
  // Aggregate demand per variant so two lines of the same pack can't oversell.
  const demand = new Map<string, number>();
  for (const l of input) demand.set(l.variantId, (demand.get(l.variantId) ?? 0) + l.quantity);

  const lines: PricedLine[] = input.map((l, index) => {
    const v = variants.get(l.variantId);
    const base = {
      index, variantId: l.variantId, optionIds: l.optionIds, quantity: l.quantity,
      productId: "", productSlug: "", productName: "Unavailable item", variantLabel: "", imagePath: "", imageAlt: "",
      modifiers: [], unitPricePaise: 0, modifiersPaise: 0, lineTotalPaise: 0, taxRateBps: 0, taxIncludedPaise: 0, available: null,
    };
    if (!v) return { ...base, problem: "UNAVAILABLE" as const };
    const p = v.product;
    const info = {
      ...base, productId: p.id, productSlug: p.slug, productName: p.name, variantLabel: v.label,
      imagePath: p.imagePath, imageAlt: p.imageAlt, taxRateBps: p.taxRateBps, available: v.stockQty,
    };
    if (!v.active || !p.active) return { ...info, problem: "UNAVAILABLE" as const };

    // Validate modifiers against the product's groups.
    const chosen: PricedLine["modifiers"] = [];
    let modsPerUnit = 0;
    const seen = new Set<string>();
    let invalid = false;
    for (const g of p.modifierGroups) {
      const picks = g.options.filter((o) => l.optionIds.includes(o.id));
      if (picks.some((o) => !o.active) || picks.length < g.minSelect || picks.length > g.maxSelect) invalid = true;
      for (const o of picks) {
        seen.add(o.id);
        chosen.push({ group: g.name, name: o.name, priceDeltaPaise: o.priceDeltaPaise });
        modsPerUnit += o.priceDeltaPaise;
      }
    }
    if (l.optionIds.some((id) => !seen.has(id)) || new Set(l.optionIds).size !== l.optionIds.length) invalid = true;

    const unit = v.pricePaise + modsPerUnit;
    const lineTotal = unit * l.quantity;
    const priced = {
      ...info, modifiers: chosen, unitPricePaise: unit, modifiersPaise: modsPerUnit,
      lineTotalPaise: lineTotal, taxIncludedPaise: includedTax(lineTotal, p.taxRateBps),
    };
    if (invalid) return { ...priced, problem: "INVALID_OPTIONS" as const };
    if (v.soldOut || v.stockQty === 0) return { ...priced, problem: "SOLD_OUT" as const };
    if (v.stockQty !== null && (demand.get(v.id) ?? 0) > v.stockQty) return { ...priced, problem: "INSUFFICIENT_STOCK" as const };
    return { ...priced, problem: null };
  });

  const ok = lines.filter((l) => !l.problem);
  return {
    lines,
    subtotalPaise: ok.reduce((s, l) => s + l.lineTotalPaise, 0),
    modifiersPaise: ok.reduce((s, l) => s + l.modifiersPaise * l.quantity, 0),
    taxIncludedPaise: ok.reduce((s, l) => s + l.taxIncludedPaise, 0),
    hasProblems: lines.some((l) => l.problem),
  };
}
