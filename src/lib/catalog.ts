import { cache } from "react";
import { db } from "./db";
import type { CatalogVariant } from "./pricing";

export const getCategories = cache(() =>
  db.category.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      products: {
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } } },
      },
    },
  }),
);

export const getProduct = cache((slug: string) =>
  db.product.findFirst({
    where: { slug, active: true },
    include: {
      category: true,
      variants: { where: { active: true }, orderBy: { sortOrder: "asc" } },
      modifierGroups: { orderBy: { sortOrder: "asc" }, include: { options: { where: { active: true }, orderBy: { sortOrder: "asc" } } } },
      allergens: { orderBy: { allergen: "asc" } },
    },
  }),
);

export const getSettings = cache(async () => {
  const s = await db.storeSettings.findUnique({ where: { id: 1 } });
  if (!s) throw new Error("Store settings missing — run the seed");
  return s;
});

export async function loadVariants(ids: string[]): Promise<Map<string, CatalogVariant>> {
  const rows = await db.productVariant.findMany({
    where: { id: { in: [...new Set(ids)] } },
    include: { product: { include: { modifierGroups: { include: { options: true } } } } },
  });
  return new Map(rows.map((r) => [r.id, r as CatalogVariant]));
}

export function variantAvailability(v: { soldOut: boolean; stockQty: number | null; active: boolean }) {
  if (!v.active || v.soldOut || v.stockQty === 0) return "SOLD_OUT" as const;
  if (v.stockQty !== null && v.stockQty <= 3) return "LOW" as const;
  return "IN_STOCK" as const;
}
