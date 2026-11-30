import type { MetadataRoute } from "next";
import { loadCatalog } from "@/lib/catalog";
import { absolute, dishPath } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { categories, products } = await loadCatalog();
  const now = new Date();
  return [
    { url: absolute("/"), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: absolute("/menu"), lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: absolute(`/menu/${c.slug}`), lastModified: now, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({ url: absolute(dishPath(p.categorySlug, p.slug)), lastModified: now, changeFrequency: "weekly" as const, priority: 0.8, images: [absolute(p.image)] })),
    { url: absolute("/policies"), lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];
}
