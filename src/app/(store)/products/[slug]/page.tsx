import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductConfigurator } from "@/components/product-configurator";
import { PinCheck, RestockForm, WishlistToggle } from "@/components/product-extras";
import catalogue from "../../../../../data/catalogue.json" with { type: "json" };
import { ViewIn3D } from "@/components/view-in-3d";
import { db } from "@/lib/db";
import { getProduct, variantAvailability } from "@/lib/catalog";
import { formatINR } from "@/lib/money";
import { abs, JsonLd } from "@/lib/seo";
import { storeStatus } from "@/lib/store";

export const revalidate = 60;

export async function generateStaticParams() {
  return (await db.product.findMany({ where: { active: true }, select: { slug: true } })).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return {};
  const from = Math.min(...p.variants.map((v) => v.pricePaise));
  return {
    title: `${p.name}, from ${formatINR(from)}`,
    description: `${p.shortDesc} From Ammima's Masala, Chennai. ${p.variants.map((v) => `${v.label} ${formatINR(v.pricePaise)}`).join(", ")}.`,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { type: "website", title: p.name, description: p.shortDesc, images: [{ url: p.imagePath, alt: p.imageAlt }] },
  };
}

const STATUS_TEXT = { CONTAINS: "Contains", MAY_CONTAIN: "May contain", FREE_FROM: "Free from", UNKNOWN: "Not confirmed yet" } as const;
type CatEntry = { slug: string; pairsWith?: string[]; shippingNote?: string };
const extras = new Map((catalogue.products as CatEntry[]).map((c) => [c.slug, c]));

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p, status] = await Promise.all([getProduct(slug), storeStatus()]);
  if (!p) notFound();

  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    image: abs(p.imagePath),
    brand: { "@type": "Brand", name: "Ammima's Masala" },
    category: p.category.name,
    offers: p.variants.map((v) => ({
      "@type": "Offer",
      name: v.label,
      price: (v.pricePaise / 100).toFixed(2),
      priceCurrency: "INR",
      availability: variantAvailability(v) === "SOLD_OUT" ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      url: abs(`/products/${p.slug}`),
      seller: { "@id": abs("/#business") },
    })),
  };
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Shop", item: abs("/shop") },
      { "@type": "ListItem", position: 2, name: p.category.name, item: abs(`/shop/${p.category.slug}`) },
      { "@type": "ListItem", position: 3, name: p.name, item: abs(`/products/${p.slug}`) },
    ],
  };
  const unknownCount = p.allergens.filter((a) => a.status === "UNKNOWN").length;
  const photo = (
    <Image src={p.imagePath} alt={p.imageAlt} width={960} height={720} priority sizes="(min-width: 768px) 50vw, 100vw" className="aspect-[4/3] w-full rounded-[1.75rem] object-cover" />
  );
  const extra = extras.get(p.slug);
  const pairs = extra?.pairsWith?.length ? await db.product.findMany({ where: { slug: { in: extra.pairsWith }, active: true }, include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } } } }) : [];
  const soldOutPacks = p.variants.filter((v) => variantAvailability(v) === "SOLD_OUT");
  const label: [string, string | null][] = [["Ingredients", p.ingredients], ["Nutrition", p.nutrition], ["Shelf life", p.shelfLife], ["Storage", p.storage]];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <JsonLd data={productLd} />
      <JsonLd data={crumbs} />
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <ol className="flex flex-wrap gap-1">
          <li><Link href="/shop" className="hover:underline">Shop</Link> /</li>
          <li><Link href={`/shop/${p.category.slug}`} className="hover:underline">{p.category.name}</Link> /</li>
          <li aria-current="page" className="text-ink">{p.name}</li>
        </ol>
      </nav>
      <div className="mt-4 grid gap-8 md:grid-cols-2 md:gap-12">
        <div>
          {p.slug === "homemade-ghee" ? <ViewIn3D label={p.name}>{photo}</ViewIn3D> : photo}
          <p className="mt-2 text-xs text-muted">Illustrative image. The approved photo of the real pack and label will replace it.</p>
        </div>
        <div>
          <h1 className="text-[2.6rem] leading-[1] md:text-[3.2rem]">{p.name}</h1>
          <p className="mt-3 text-lg text-muted">{p.description}</p>
          <div className="mt-4"><WishlistToggle slug={p.slug} name={p.name} /></div>
          <div className="mt-6">
            <ProductConfigurator
              slug={p.slug}
              name={p.name}
              image={p.imagePath}
              canOrder={status.canOrder}
              closedReason={status.reason}
              variants={p.variants.map((v) => ({ id: v.id, label: v.label, pricePaise: v.pricePaise, bonusGrams: v.bonusGrams, stockQty: v.stockQty, available: variantAvailability(v) }))}
              groups={p.modifierGroups.filter((g) => g.options.length > 0).map((g) => ({ id: g.id, name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect, options: g.options.map((o) => ({ id: o.id, name: o.name, priceDeltaPaise: o.priceDeltaPaise, isDefault: o.isDefault })) }))}
            />
          </div>
          {soldOutPacks.length > 0 && <div className="mt-6"><RestockForm slug={p.slug} variants={soldOutPacks.map((v) => ({ key: v.key, label: v.label }))} /></div>}
          <div className="mt-6"><PinCheck note={extra?.shippingNote ?? "Food is prepared after your order is confirmed. Dispatch time depends on the product and quantity."} /></div>
        </div>
      </div>

      <div className="mt-14 grid gap-10 md:grid-cols-2 md:gap-12">
        <section aria-labelledby="label-title">
          <h2 id="label-title" className="text-[2rem]">From the label</h2>
          <div className="rule-brass mt-2" />
          <dl className="mt-2">
            {label.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 border-b border-line/70 py-3">
                <dt className="font-semibold">{k}</dt>
                <dd className={v ? "" : "text-muted"}>{v ?? "Awaiting the kitchen\u2019s approved label. Message us if you need this before ordering."}</dd>
              </div>
            ))}
          </dl>
          {p.uses && <><h3 className="mt-6 text-xl">How to use it</h3><p className="mt-1 text-muted">{p.uses}</p></>}
        </section>
        <section aria-labelledby="alg">
          <h2 id="alg" className="text-[2rem]">Allergens</h2>
          <div className="rule-brass mt-2" />
          {p.allergenNote && <p className="mt-2">{p.allergenNote}</p>}
          {unknownCount > 0 && <p className="mt-3 text-sm text-muted">&ldquo;Not confirmed yet&rdquo; means the kitchen hasn&rsquo;t confirmed it. Don&rsquo;t assume the product is free from it. Message us if you have an allergy.</p>}
          <table className="mt-3 w-full border-collapse text-left text-sm">
            <caption className="sr-only">Allergen information for {p.name}</caption>
            <thead><tr className="border-b border-line"><th scope="col" className="py-2">Allergen</th><th scope="col" className="py-2">Status</th></tr></thead>
            <tbody>
              {p.allergens.map((a) => (
                <tr key={a.id} className="border-b border-line/60">
                  <th scope="row" className="py-2 font-medium">{a.allergen}</th>
                  <td className={`py-2 ${a.status === "CONTAINS" ? "font-semibold text-chilli" : a.status === "UNKNOWN" ? "text-muted" : ""}`}>{STATUS_TEXT[a.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {pairs.length > 0 && (
        <section aria-labelledby="pairs" className="mt-14">
          <h2 id="pairs" className="text-[2rem]">Goes well with</h2>
          <div className="rule-brass mt-2" />
          <ul className="mt-2">
            {pairs.map((x) => (
              <li key={x.id} className="flex flex-wrap items-baseline gap-x-3 border-b border-line/70 py-3">
                <Link href={`/products/${x.slug}`} className="font-display text-[1.35rem] font-semibold hover:text-leaf hover:underline">{x.name}</Link>
                <span className="tabular text-sm text-muted">{x.variants.map((v) => `${v.label} ${formatINR(v.pricePaise)}`).join(", ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
