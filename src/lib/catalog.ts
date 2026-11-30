import "server-only";
import { asc, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import type { CatalogProduct } from "./pricing";
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from "./settings";
import type { Closure } from "./fulfillment";
import { istParts } from "./time";

export type Category = { id: number; slug: string; name: string; description: string };

export async function loadCatalog(): Promise<{ categories: Category[]; products: CatalogProduct[] }> {
  const [cats, prods, vars, groups, opts, links] = await Promise.all([
    db.select().from(schema.categories).orderBy(asc(schema.categories.sort)),
    db.select().from(schema.products).orderBy(asc(schema.products.sort)),
    db.select().from(schema.variants).orderBy(asc(schema.variants.sort)),
    db.select().from(schema.modifierGroups).orderBy(asc(schema.modifierGroups.sort)),
    db.select().from(schema.modifierOptions).orderBy(asc(schema.modifierOptions.sort)),
    db.select().from(schema.productModifierGroups),
  ]);
  const catById = new Map(cats.map((c) => [c.id, c]));
  const products: CatalogProduct[] = prods.map((p) => ({
    id: p.id, slug: p.slug, categorySlug: catById.get(p.categoryId)!.slug, categoryName: catById.get(p.categoryId)!.name,
    name: p.name, tagline: p.tagline, description: p.description, image: p.image, imageAlt: p.imageAlt,
    ingredients: p.ingredients, allergens: p.allergens, storage: p.storage, bestWith: p.bestWith,
    isSignature: p.isSignature, isAvailable: p.isAvailable, taxRateBps: p.taxRateBps, approval: p.approval,
    variants: vars.filter((v) => v.productId === p.id).map((v) => ({
      id: v.id, label: v.label, grams: v.grams, bonusGrams: v.bonusGrams, pricePaise: v.pricePaise, stock: v.stock, isAvailable: v.isAvailable,
    })),
    groups: links.filter((l) => l.productId === p.id).map((l) => groups.find((g) => g.id === l.groupId)!)
      .sort((a, b) => a.sort - b.sort)
      .map((g) => ({
        id: g.id, key: g.key, name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect,
        options: opts.filter((o) => o.groupId === g.id).map((o) => ({ id: o.id, label: o.label, pricePaise: o.pricePaise, isDefault: o.isDefault, isAvailable: o.isAvailable })),
      })),
  }));
  return { categories: cats.map(({ id, slug, name, description }) => ({ id, slug, name, description })), products };
}

export async function loadSettings(): Promise<Settings> {
  const rows = await db.select().from(schema.settings).limit(1);
  if (!rows.length) return DEFAULT_SETTINGS;
  const parsed = settingsSchema.safeParse(rows[0].data);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function loadClosures(now = new Date()): Promise<Closure[]> {
  const today = istParts(now).dateKey;
  const rows = await db.select().from(schema.closures).where(gte(schema.closures.day, today));
  return rows.map((r) => ({ day: r.day, reason: r.reason, blockAllOrders: r.blockAllOrders }));
}

export function isAvailable(p: CatalogProduct) {
  return p.isAvailable && p.variants.some((v) => v.isAvailable && v.stock !== 0);
}
export function fromPrice(p: CatalogProduct) {
  return Math.min(...p.variants.map((v) => v.pricePaise));
}
