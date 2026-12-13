import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { abs } from "@/lib/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cats, products] = await Promise.all([
    db.category.findMany({ select: { slug: true } }),
    db.product.findMany({ where: { active: true }, select: { slug: true, updatedAt: true, imagePath: true } }),
  ]);
  return [
    { url: abs("/"), changeFrequency: "weekly", priority: 1, images: [abs("/images/og/home.jpg")] },
    { url: abs("/shop"), changeFrequency: "daily", priority: 0.9 },
    { url: abs("/gifting"), changeFrequency: "monthly", priority: 0.6 },
    { url: abs("/faq"), changeFrequency: "monthly", priority: 0.5 },
    ...cats.map((c) => ({ url: abs(`/shop/${c.slug}`), changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({ url: abs(`/products/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "weekly" as const, priority: 0.8, images: [abs(p.imagePath)] })),
    ...["shipping", "refunds", "privacy", "terms"].map((s) => ({ url: abs(`/policies/${s}`), changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
