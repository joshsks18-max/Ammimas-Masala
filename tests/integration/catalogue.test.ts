// Acceptance checks from the Dec 2026 brief: the 14 confirmed pack prices, and the ghee + podi pair
// totals (before shipping or any discount), computed by the same server code checkout uses.
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { loadVariants } from "@/lib/catalog";
import { priceCart } from "@/lib/pricing";
import { POST as quote } from "@/app/api/cart/quote/route";
import { createEnquiry } from "@/lib/enquiries/create";
import catalogue from "../../data/catalogue.json" with { type: "json" };
import { GHEE_1KG, GHEE_500G, PODI_500G, checkout } from "./helpers";

// The approved menu, in rupees, exactly as given in the brief.
const MENU: [string, number, number][] = [
  ["Ammima's Ghee", 450, 850],
  ["All in One Masala (Curry)", 399, 699],
  ["Turmeric Powder (Organic)", 299, 499],
  ["Ginger Garlic Paste", 349, 599],
  ["Green Chilli Coriander Ginger Garlic Paste (Signature)", 399, 699],
  ["Signature Chilli Powder", 449, 799],
  ["Curry Leaf Idli Podi", 400, 750],
];

async function serverSubtotal(ids: string[]) {
  const cart = ids.map((variantId) => ({ variantId, optionIds: [], quantity: 1 }));
  return priceCart(cart, await loadVariants(ids));
}

describe("confirmed retail catalogue", () => {
  it("has exactly the 14 approved pack prices, in paise, in the database and the catalogue file", async () => {
    const rows = await db.productVariant.findMany({ where: { active: true, product: { active: true } }, include: { product: true } });
    expect(rows).toHaveLength(14);
    for (const [name, half, kilo] of MENU) {
      const packs = rows.filter((r) => r.product.name === name);
      expect(packs.map((p) => [p.weightGrams, p.pricePaise]).sort((a, b) => a[0] - b[0]), name).toEqual([[500, half * 100], [1000, kilo * 100]]);
      expect(packs.every((p) => p.bonusGrams === 0)).toBe(true);
      const file = catalogue.products.find((p) => p.name === name)!;
      expect(file.packs.map((p) => [p.grams, p.pricePaise])).toEqual([[500, half * 100], [1000, kilo * 100]]);
    }
  });

  it("500 g ghee + 500 g podi = ₹850", async () => {
    const q = await serverSubtotal([GHEE_500G, PODI_500G]);
    expect(q.hasProblems).toBe(false);
    expect(q.subtotalPaise).toBe(85000);
  });

  it("1 kg ghee + 500 g podi = ₹1,250", async () => {
    const q = await serverSubtotal([GHEE_1KG, PODI_500G]);
    expect(q.subtotalPaise).toBe(125000);
  });

  it("the public quote API and checkout charge the same pair total; client-sent prices are ignored", async () => {
    const res = await quote(new Request("http://127.0.0.1:9/api/cart/quote", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://127.0.0.1:9" },
      body: JSON.stringify({ cart: [{ variantId: GHEE_1KG, optionIds: [], quantity: 1, unitPricePaise: 1 }, { variantId: PODI_500G, optionIds: [], quantity: 1 }] }),
    }));
    const j = await res.json();
    expect(res.status, JSON.stringify(j)).toBe(200);
    expect(j.quote.subtotalPaise).toBe(125000);
    expect(j.totalPaise).toBe(125000); // no PIN given, so no shipping yet
    const r = await checkout([{ variantId: GHEE_1KG, optionIds: [], quantity: 1 }, { variantId: PODI_500G, optionIds: [], quantity: 1 }]);
    expect(r.order.subtotalPaise).toBe(125000);
  });

  it("free shipping is off in every zone", async () => {
    expect(await db.deliveryZone.count({ where: { freeAboveSubtotalPaise: { not: null } } })).toBe(0);
    expect(await db.deliveryZone.count({ where: { feePaise: 0 } })).toBe(0);
  });

  it("no label facts are invented: ingredients, nutrition, shelf life and storage stay empty until supplied", async () => {
    const withFacts = await db.product.count({ where: { OR: [{ ingredients: { not: null } }, { nutrition: { not: null } }, { shelfLife: { not: null } }, { storage: { not: null } }] } });
    expect(withFacts).toBe(0);
  });
});

describe("public enquiries", () => {
  it("stores a wholesale quote request and rejects one with no way to reply", async () => {
    const ok = await createEnquiry({ kind: "WHOLESALE", name: "Test Restaurant Buyer", phone: "98765 43210", message: "20 kg chilli powder a month", consentToContact: true });
    expect(ok.ok).toBe(true);
    const e = await db.enquiry.findFirstOrThrow({ where: { kind: "WHOLESALE" }, orderBy: { createdAt: "desc" } });
    expect(e.phone).toBe("9876543210");
    const bad = await createEnquiry({ kind: "GIFTING", name: "No Contact", message: "Diwali hampers", consentToContact: true });
    expect(bad).toMatchObject({ ok: false, field: "phone" });
    const noConsent = await createEnquiry({ kind: "GIFTING", name: "No Consent", email: "a@example.test", message: "Diwali hampers" });
    expect(noConsent).toMatchObject({ ok: false, field: "consentToContact" });
  });

  it("restock requests need a real product and are not stored twice", async () => {
    const a = await createEnquiry({ kind: "RESTOCK", name: "Restock request", productSlug: "curry-leaf-idli-podi", variantKey: "1kg", email: "x@example.test", consentToContact: true });
    const b = await createEnquiry({ kind: "RESTOCK", name: "Restock request", productSlug: "curry-leaf-idli-podi", variantKey: "1kg", email: "x@example.test", consentToContact: true });
    expect(a.ok && b.ok && b.duplicate).toBe(true);
    expect(await createEnquiry({ kind: "RESTOCK", name: "Restock request", productSlug: "nope", email: "x@example.test", consentToContact: true })).toMatchObject({ ok: false, field: "productSlug" });
  });
});
