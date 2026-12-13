import { describe, expect, it } from "vitest";
import { priceCart, type CatalogVariant } from "@/lib/pricing";
import { formatINR, includedTax } from "@/lib/money";

const product = (over: Partial<CatalogVariant["product"]> = {}): CatalogVariant["product"] => ({
  id: "p1", slug: "ghee", name: "Ghee", imagePath: "/x.jpg", imageAlt: "", active: true, taxRateBps: 500,
  modifierGroups: [
    { id: "g1", name: "Packing", minSelect: 1, maxSelect: 1, options: [{ id: "std", name: "Standard", priceDeltaPaise: 0, active: true }, { id: "gift", name: "Gift box", priceDeltaPaise: 6000, active: true }] },
    { id: "g2", name: "Note", minSelect: 0, maxSelect: 1, options: [{ id: "card", name: "Card", priceDeltaPaise: 0, active: true }] },
  ],
  ...over,
});
const v = (over: Partial<CatalogVariant> = {}): CatalogVariant => ({ id: "v1", label: "500 g", pricePaise: 49500, stockQty: null, soldOut: false, active: true, product: product(), ...over });
const map = (...vs: CatalogVariant[]) => new Map(vs.map((x) => [x.id, x]));

describe("priceCart (server-side pricing)", () => {
  it("prices base + modifier charges × quantity, GST-inclusive", () => {
    const q = priceCart([{ variantId: "v1", optionIds: ["gift"], quantity: 2 }], map(v()));
    expect(q.lines[0].unitPricePaise).toBe(55500);
    expect(q.subtotalPaise).toBe(111000);
    expect(q.modifiersPaise).toBe(12000);
    expect(q.taxIncludedPaise).toBe(includedTax(111000, 500));
    expect(q.taxIncludedPaise).toBe(5286); // 1110 × 5/105
    expect(q.hasProblems).toBe(false);
  });
  it("rejects missing required modifier and foreign option ids", () => {
    expect(priceCart([{ variantId: "v1", optionIds: [], quantity: 1 }], map(v())).lines[0].problem).toBe("INVALID_OPTIONS");
    expect(priceCart([{ variantId: "v1", optionIds: ["std", "evil"], quantity: 1 }], map(v())).lines[0].problem).toBe("INVALID_OPTIONS");
    expect(priceCart([{ variantId: "v1", optionIds: ["std", "std"], quantity: 1 }], map(v())).lines[0].problem).toBe("INVALID_OPTIONS");
  });
  it("flags sold-out lines but keeps the rest of the order priced", () => {
    const out = v({ id: "v2", soldOut: true });
    const q = priceCart([{ variantId: "v1", optionIds: ["std"], quantity: 1 }, { variantId: "v2", optionIds: ["std"], quantity: 1 }], map(v(), out));
    expect(q.lines[1].problem).toBe("SOLD_OUT");
    expect(q.subtotalPaise).toBe(49500);
    expect(q.hasProblems).toBe(true);
  });
  it("aggregates demand across lines against tracked stock", () => {
    const q = priceCart([{ variantId: "v1", optionIds: ["std"], quantity: 1 }, { variantId: "v1", optionIds: ["gift"], quantity: 1 }], map(v({ stockQty: 1 })));
    expect(q.lines.every((l) => l.problem === "INSUFFICIENT_STOCK")).toBe(true);
  });
  it("unknown variant → UNAVAILABLE", () => {
    expect(priceCart([{ variantId: "nope", optionIds: [], quantity: 1 }], map(v())).lines[0].problem).toBe("UNAVAILABLE");
  });
  it("formats rupees with Indian grouping", () => {
    expect(formatINR(12345600)).toBe("₹1,23,456");
  });
});
