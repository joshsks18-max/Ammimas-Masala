import type { Metadata } from "next";
import { loadCatalog, isAvailable, loadSettings, loadClosures } from "@/lib/catalog";
import { storeStatus } from "@/lib/fulfillment";
import { CategoryNav } from "@/components/CategoryNav";
import { ProductCard } from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";
import { absolute, dishPath } from "@/lib/site";

export const metadata: Metadata = {
  title: "Menu — Ghee, Masalas & Fresh Pastes",
  description: "Browse Ammima's homemade ghee, All-in-One Curry Masala, Signature Chilli Powder, organic turmeric and fresh ginger-garlic pastes. 250 g, 500 g and 1 kg (+200 g free) packs.",
  alternates: { canonical: "/menu" },
  openGraph: { url: "/menu", title: "Ammima's Masala — Menu" },
};

export default async function MenuPage() {
  const [{ categories, products }, settings, closures] = await Promise.all([loadCatalog(), loadSettings(), loadClosures()]);
  const store = storeStatus(settings, closures);
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "ItemList", name: "Ammima's Masala menu",
        itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absolute(dishPath(p.categorySlug, p.slug)), name: p.name })),
      }} />
      <div className="container" style={{ paddingTop: 24 }}>
        <span className="eyebrow">Order online · delivery across India</span>
        <h1>Our menu</h1>
        <p className="muted" style={{ maxWidth: 640 }}>Every jar is made in small batches in our Chennai home kitchen. 1 kg packs include 200 g extra, free.</p>
        {!store.orderingOpen && <div className="alert alert-warn" role="status"><strong>{store.headline}.</strong> {store.reason}</div>}
      </div>
      <CategoryNav categories={categories} />
      <div className="container">
        {categories.map((c) => {
          const items = products.filter((p) => p.categorySlug === c.slug);
          if (!items.length) return null;
          return (
            <section key={c.slug} className="section" style={{ paddingTop: 28, paddingBottom: 8 }} aria-labelledby={`cat-${c.slug}`}>
              <div className="section-head"><div><h2 id={`cat-${c.slug}`}>{c.name}</h2><p className="muted">{c.description}</p></div></div>
              <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} available={isAvailable(p)} />)}</div>
            </section>
          );
        })}
      </div>
    </>
  );
}
