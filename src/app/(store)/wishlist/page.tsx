import type { Metadata } from "next";
import { WishlistView } from "@/components/wishlist-view";
import { getCategories } from "@/lib/catalog";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false, follow: false } };

export default async function Wishlist() {
  const products = (await getCategories()).flatMap((c) => c.products).map((p) => ({ slug: p.slug, name: p.name, variants: p.variants.map((v) => ({ label: v.label, pricePaise: v.pricePaise })) }));
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-[3rem] leading-none">Wishlist</h1>
      <p className="mt-2 text-sm text-muted">Saved on this device.</p>
      <WishlistView products={products} />
    </div>
  );
}
