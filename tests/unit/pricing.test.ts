import { describe, expect, it } from "vitest";
import { priceCart, inclusiveTax, exclusiveTax, type CatalogProduct } from "@/lib/pricing";

const product = (over: Partial<CatalogProduct> = {}): CatalogProduct => ({
  id: 1, slug: "chilli", categorySlug: "masalas", categoryName: "Masalas", name: "Signature Chilli Powder", tagline: "", description: "",
  image: "", imageAlt: "", ingredients: null, allergens: { contains: null, mayContain: null }, storage: null, bestWith: null,
  isSignature: true, isAvailable: true, taxRateBps: 500, approval: "sample",
  variants: [
    { id: 10, label: "250 g", grams: 250, bonusGrams: 0, pricePaise: 13500, stock: 5, isAvailable: true },
    { id: 11, label: "1 kg", grams: 1000, bonusGrams: 200, pricePaise: 46000, stock: 1, isAvailable: true },
    { id: 12, label: "500 g", grams: 500, bonusGrams: 0, pricePaise: 24500, stock: null, isAvailable: false },
  ],
  groups: [
    { id: 1, key: "packaging", name: "Packaging", minSelect: 1, maxSelect: 1, options: [
      { id: 100, label: "Pouch", pricePaise: 0, isDefault: true, isAvailable: true },
      { id: 101, label: "Glass jar", pricePaise: 4000, isDefault: false, isAvailable: true }] },
    { id: 2, key: "gift", name: "Gift", minSelect: 0, maxSelect: 1, options: [{ id: 200, label: "Gift wrap", pricePaise: 3000, isDefault: false, isAvailable: true }] },
  ],
  ...over,
});
const inclusive = { mode: "inclusive" as const, label: "GST", gstin: null };

describe("priceCart", () => {
  it("adds modifier charges per unit and multiplies by quantity", () => {
    const q = priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [101, 200], quantity: 2 }], inclusive, 0);
    expect(q.issues).toEqual([]);
    expect(q.lines[0].unitPricePaise).toBe(13500 + 4000 + 3000);
    expect(q.lines[0].lineTotalPaise).toBe(41000);
    expect(q.subtotalPaise).toBe(41000);
    expect(q.totalPaise).toBe(41000); // GST inclusive: not added on top
    expect(q.taxPaise).toBe(inclusiveTax(41000, 500));
  });
  it("adds exclusive tax and delivery fee to the total", () => {
    const q = priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [100], quantity: 1 }], { mode: "exclusive", label: "GST", gstin: null }, 15000);
    expect(q.taxPaise).toBe(675);
    expect(q.totalPaise).toBe(13500 + 675 + 15000);
  });
  it("supports no-tax mode", () => {
    const q = priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [100], quantity: 1 }], { mode: "none", label: "GST", gstin: null });
    expect(q.taxPaise).toBe(0); expect(q.totalPaise).toBe(13500);
  });
  it("flags sold-out variants but keeps the rest of the cart", () => {
    const q = priceCart([product()], [
      { productId: 1, variantId: 12, optionIds: [100], quantity: 1 },
      { productId: 1, variantId: 10, optionIds: [100], quantity: 1 },
    ], inclusive);
    expect(q.issues).toHaveLength(1);
    expect(q.issues[0].code).toBe("SOLD_OUT");
    expect(q.lines).toHaveLength(1);
    expect(q.subtotalPaise).toBe(13500);
  });
  it("checks stock across lines of the same variant with different options", () => {
    const q = priceCart([product()], [
      { productId: 1, variantId: 11, optionIds: [100], quantity: 1 },
      { productId: 1, variantId: 11, optionIds: [101], quantity: 1 },
    ], inclusive);
    expect(q.issues.every((i) => i.code === "INSUFFICIENT_STOCK")).toBe(true);
    expect(q.issues).toHaveLength(2);
  });
  it("rejects missing required options and options from other products", () => {
    expect(priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [], quantity: 1 }], inclusive).issues[0].code).toBe("INVALID_OPTIONS");
    expect(priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [100, 999], quantity: 1 }], inclusive).issues[0].code).toBe("INVALID_OPTIONS");
    expect(priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [100, 101], quantity: 1 }], inclusive).issues[0].code).toBe("INVALID_OPTIONS");
  });
  it("rejects unknown items and invalid quantities", () => {
    expect(priceCart([product()], [{ productId: 9, variantId: 10, optionIds: [], quantity: 1 }], inclusive).issues[0].code).toBe("NOT_FOUND");
    expect(priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [100], quantity: 0 }], inclusive).issues[0].code).toBe("INVALID_QUANTITY");
    expect(priceCart([product()], [{ productId: 1, variantId: 10, optionIds: [100], quantity: 21 }], inclusive).issues[0].code).toBe("INVALID_QUANTITY");
  });
  it("treats a product-level sold-out toggle as sold out", () => {
    const q = priceCart([product({ isAvailable: false })], [{ productId: 1, variantId: 10, optionIds: [100], quantity: 1 }], inclusive);
    expect(q.issues[0].code).toBe("SOLD_OUT");
  });
});

describe("tax helpers", () => {
  it("computes inclusive GST at 5%", () => { expect(inclusiveTax(10500, 500)).toBe(500); expect(exclusiveTax(10000, 500)).toBe(500); });
});
