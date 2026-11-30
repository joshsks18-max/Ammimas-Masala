import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { loadCatalog, isAvailable } from "@/lib/catalog";
import { CategoryNav } from "@/components/CategoryNav";
import { ProductCard } from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";
import { absolute } from "@/lib/site";

type Props = { params: Promise<{ category: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const { categories, products } = await loadCatalog();
  const c = categories.find((x) => x.slug === category);
  if (!c) return { title: "Not found", robots: { index: false } };
  const img = products.find((p) => p.categorySlug === c.slug)?.image ?? "/images/og-default.jpg";
  return {
    title: `${c.name} — Order Online`,
    description: `${c.description} Order ${c.name.toLowerCase()} from Ammima's Masala, Chennai — delivered across India.`,
    alternates: { canonical: `/menu/${c.slug}` },
    openGraph: { url: `/menu/${c.slug}`, title: `${c.name} | Ammima's Masala`, images: [{ url: img, width: 480, height: 360, alt: c.name }] },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { category } = await params;
  const { categories, products } = await loadCatalog();
  const c = categories.find((x) => x.slug === category);
  if (!c) notFound();
  const items = products.filter((p) => p.categorySlug === c.slug);
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Menu", item: absolute("/menu") },
        { "@type": "ListItem", position: 2, name: c.name, item: absolute(`/menu/${c.slug}`) }] }} />
      <div className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/menu">Menu</Link></li><li aria-current="page">{c.name}</li></ol></nav>
        <h1>{c.name}</h1>
        <p className="muted" style={{ maxWidth: 640 }}>{c.description}</p>
      </div>
      <CategoryNav categories={categories} current={c.slug} />
      <div className="container section" style={{ paddingTop: 24 }}>
        <div className="grid">{items.map((p) => <ProductCard key={p.id} p={p} available={isAvailable(p)} />)}</div>
      </div>
    </>
  );
}
