import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { loadCatalog, isAvailable, fromPrice, loadSettings, loadClosures } from "@/lib/catalog";
import { storeStatus } from "@/lib/fulfillment";
import { formatINR } from "@/lib/money";
import { absolute, dishPath } from "@/lib/site";
import { JsonLd } from "@/components/JsonLd";
import { DishConfigurator } from "@/components/DishConfigurator";

type Props = { params: Promise<{ category: string; dish: string }> };

async function find(params: Props["params"]) {
  const { category, dish } = await params;
  const { products } = await loadCatalog();
  const p = products.find((x) => x.slug === dish);
  return { p, category };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { p } = await find(params);
  if (!p) return { title: "Not found", robots: { index: false } };
  const path = dishPath(p.categorySlug, p.slug);
  return {
    title: `${p.name} — from ${formatINR(fromPrice(p))}`,
    description: `${p.description.slice(0, 140)} Homemade in Chennai, delivered across India.`,
    alternates: { canonical: path },
    openGraph: { url: path, type: "website", title: `${p.name} | Ammima's Masala`, images: [{ url: p.image, width: 480, height: 360, alt: p.imageAlt }] },
  };
}

export default async function DishPage({ params }: Props) {
  const { p, category } = await find(params);
  if (!p) notFound();
  if (p.categorySlug !== category) permanentRedirect(dishPath(p.categorySlug, p.slug));
  const [settings, closures] = await Promise.all([loadSettings(), loadClosures()]);
  const store = storeStatus(settings, closures);
  const available = isAvailable(p);
  const a = p.allergens;

  return (
    <div className="container">
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description, image: absolute(p.image),
        brand: { "@type": "Brand", name: "Ammima's Masala" }, category: p.categoryName,
        offers: p.variants.map((v) => ({
          "@type": "Offer", name: v.label, price: (v.pricePaise / 100).toFixed(2), priceCurrency: "INR", url: absolute(dishPath(p.categorySlug, p.slug)),
          availability: p.isAvailable && v.isAvailable && v.stock !== 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          seller: { "@id": `${absolute("/")}#business` },
        })),
      }} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Menu", item: absolute("/menu") },
        { "@type": "ListItem", position: 2, name: p.categoryName, item: absolute(`/menu/${p.categorySlug}`) },
        { "@type": "ListItem", position: 3, name: p.name, item: absolute(dishPath(p.categorySlug, p.slug)) }] }} />

      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol><li><Link href="/menu">Menu</Link></li><li><Link href={`/menu/${p.categorySlug}`}>{p.categoryName}</Link></li><li aria-current="page">{p.name}</li></ol>
      </nav>

      <div className="dish">
        <div className="dish-media">
          <div className="frame"><Image src={p.image} alt={p.imageAlt} width={480} height={360} sizes="(min-width: 900px) 50vw, 100vw" priority quality={80} /></div>
        </div>
        <div>
          <span className="eyebrow">{p.isSignature ? "Ammima's signature · " : ""}{p.tagline}</span>
          <h1 style={{ fontSize: "clamp(1.8rem,4.5vw,2.6rem)" }}>{p.name}</h1>
          <p>{p.description}</p>
          {!available && <div className="alert alert-error" role="status"><strong>Sold out right now.</strong> Check back soon or message us on WhatsApp.</div>}
          {!store.orderingOpen && <div className="alert alert-warn" role="status"><strong>{store.headline}.</strong> {store.reason}</div>}

          <DishConfigurator product={{
            id: p.id, name: p.name, image: p.image, href: dishPath(p.categorySlug, p.slug), isAvailable: p.isAvailable && store.orderingOpen,
            variants: p.variants.map((v) => ({ id: v.id, label: v.label, pricePaise: v.pricePaise, bonusGrams: v.bonusGrams, available: v.isAvailable && v.stock !== 0, lowStock: v.stock !== null && v.stock > 0 && v.stock <= 3 ? v.stock : null })),
            groups: p.groups,
          }} />

          <div className="facts">
            <details open>
              <summary>Ingredients</summary>
              <div className="fact-body">{p.ingredients ?? <span className="unknown">Not yet provided by the kitchen</span>}</div>
            </details>
            <details open>
              <summary>Allergens</summary>
              <div className="fact-body">
                <p style={{ margin: "0 0 6px" }}><strong>Contains: </strong>{a.contains === null ? <span className="unknown">Unknown — not yet declared</span> : a.contains.length ? a.contains.join(", ") : "None declared"}</p>
                <p style={{ margin: 0 }}><strong>May contain (shared kitchen): </strong>{a.mayContain === null ? <span className="unknown">Unknown — not yet declared</span> : a.mayContain.length ? a.mayContain.join(", ") : "None declared"}</p>
                {(a.contains === null || a.mayContain === null) && <p className="small muted" style={{ marginTop: 8 }}>If you have a food allergy, please call or WhatsApp us before ordering.</p>}
              </div>
            </details>
            {p.bestWith && <details><summary>Best enjoyed with</summary><div className="fact-body">{p.bestWith}</div></details>}
            <details>
              <summary>Storage &amp; shelf life</summary>
              <div className="fact-body">{p.storage ?? <span className="unknown">Not yet provided by the kitchen</span>}</div>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
