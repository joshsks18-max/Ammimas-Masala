import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct, listApprovedReviews, listProducts, toCard } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { categoryLabel } from "@/lib/pricing";
import { SITE } from "@/lib/site";
import { ProductPurchase } from "@/components/product/ProductPurchase";
import { ProductCard } from "@/components/product/ProductCard";
import { productImageSrc } from "@/components/ProductImage";
import { ReviewList, Stars } from "@/components/reviews/Reviews";
import { ReviewForm } from "@/components/reviews/ReviewForm";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return { title: "Product not found" };
  const img = productImageSrc(p.slug, p.imageId);
  return {
    title: `${p.name} | Buy Online`,
    description: `${p.shortDescription} Made in Chennai, delivered across India. 250g, 500g and 1kg packs.`,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { title: p.name, description: p.shortDescription, images: [{ url: img, alt: p.name }], type: "website" },
  };
}

const PENDING = "Being confirmed by Ammima's Masala. Contact us if you need this before ordering.";

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, settings, all] = await Promise.all([getProduct(slug), getSettings(), listProducts()]);
  if (!product) notFound();
  const reviews = await listApprovedReviews(product.id, 24);
  const related = [...all.filter((p) => p.id !== product.id && p.category === product.category), ...all.filter((p) => p.id !== product.id && p.category !== product.category)].slice(0, 3);

  const priced = product.variants.filter((v) => v.pricePaise != null);
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: [`${SITE.url}${productImageSrc(product.slug, product.imageId)}`],
    brand: { "@type": "Brand", name: SITE.name },
    category: categoryLabel(product.category),
    sku: product.slug,
  };
  if (priced.length) {
    ld.offers = {
      "@type": "AggregateOffer",
      priceCurrency: "INR",
      lowPrice: (Math.min(...priced.map((v) => v.pricePaise!)) / 100).toFixed(2),
      highPrice: (Math.max(...priced.map((v) => v.pricePaise!)) / 100).toFixed(2),
      offerCount: priced.length,
      availability: priced.some((v) => v.stock > 0) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${SITE.url}/products/${product.slug}`,
    };
  }
  if (product.rating.count > 0) {
    ld.aggregateRating = { "@type": "AggregateRating", ratingValue: product.rating.average.toFixed(1), reviewCount: product.rating.count };
  }

  const c = settings.compliance;
  const details: [string, string | null][] = [
    ["Ingredients", product.ingredients],
    ["Nutritional information", product.nutrition],
    ["Storage instructions", product.storage],
    ["Shelf life", product.shelfLife],
    ["Allergen information", product.allergens],
  ];

  return (
    <div className="pb-24">
      <nav aria-label="Breadcrumb" className="wrap pt-8 text-sm text-ink-soft">
        <ol className="flex flex-wrap gap-2">
          <li>
            <Link href="/" className="hover:text-plum">Home</Link> /
          </li>
          <li>
            <Link href="/products" className="hover:text-plum">Products</Link> /
          </li>
          <li aria-current="page" className="text-ink">{product.name}</li>
        </ol>
      </nav>

      <section className="wrap pt-8">
        <ProductPurchase product={toCard(product)} offer={settings.offer} modelId={product.modelId} gallery={product.gallery} />
      </section>

      <section className="wrap mt-24 grid gap-12 lg:grid-cols-[1fr_1.1fr]" aria-labelledby="about-product">
        <div className="max-w-xl">
          <h2 id="about-product" className="text-4xl sm:text-5xl">
            In your kitchen
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-ink-soft">{product.description}</p>
        </div>
        <div className="divide-y divide-mauve/30 rounded-3xl bg-white px-6">
          {details.map(([label, value]) => (
            <details key={label} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
                {label}
                <span className="text-xl text-plum transition-transform group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <p className={`mt-3 whitespace-pre-line leading-relaxed ${value ? "text-ink" : "text-ink-soft"}`}>{value || PENDING}</p>
            </details>
          ))}
          <details className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
              Product and seller information
              <span className="text-xl text-plum transition-transform group-open:rotate-45" aria-hidden="true">
                +
              </span>
            </summary>
            <dl className="mt-3 grid gap-2 text-sm">
              <div className="flex gap-2"><dt className="font-semibold">Net quantity:</dt><dd>{product.variants.map((v) => v.size).join(" / ")} (as selected)</dd></div>
              <div className="flex gap-2"><dt className="font-semibold">Manufacturer:</dt><dd>{c.manufacturer ? `${c.manufacturer}${c.manufacturerAddress ? `, ${c.manufacturerAddress}` : ""}` : "To be confirmed"}</dd></div>
              <div className="flex gap-2"><dt className="font-semibold">FSSAI Lic. No.:</dt><dd>{c.fssai || "To be confirmed"}</dd></div>
              <div className="flex gap-2"><dt className="font-semibold">Country of origin:</dt><dd>India</dd></div>
              <div className="flex gap-2"><dt className="font-semibold">Customer care:</dt><dd>{SITE.phone}, {SITE.email}</dd></div>
            </dl>
          </details>
        </div>
      </section>

      <section className="wrap mt-24" aria-labelledby="pdp-reviews">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="pdp-reviews" className="text-4xl sm:text-5xl">
              Reviews
            </h2>
            {product.rating.count > 0 && (
              <p className="mt-3 flex items-center gap-3 text-ink-soft">
                <Stars value={product.rating.average} size={18} />
                {product.rating.average.toFixed(1)} from {product.rating.count} {product.rating.count === 1 ? "review" : "reviews"}
              </p>
            )}
          </div>
        </div>
        {reviews.length === 0 ? (
          <p className="mt-6 max-w-lg text-ink-soft">No reviews yet. If you&rsquo;ve cooked with this, yours could be the first.</p>
        ) : (
          <div className="mt-8">
            <ReviewList reviews={reviews} showProduct={false} />
          </div>
        )}
        <div className="mt-8">
          <ReviewForm products={[]} fixedProductId={product.id} />
        </div>
      </section>

      {related.length > 0 && (
        <section className="wrap mt-24" aria-labelledby="related">
          <h2 id="related" className="text-4xl sm:text-5xl">
            Goes well with
          </h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <ProductCard key={p.id} product={toCard(p)} offer={settings.offer} />
            ))}
          </div>
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </div>
  );
}
