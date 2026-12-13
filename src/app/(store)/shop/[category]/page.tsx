import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryNav } from "@/components/category-nav";
import { ProductCard } from "@/components/product-card";
import { SearchBox } from "@/components/search-box";
import { getCategories } from "@/lib/catalog";

export const revalidate = 300;

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  const c = (await getCategories()).find((x) => x.slug === category);
  if (!c) return {};
  return {
    title: `${c.name} from Ammima's Masala`,
    description: `${c.description} Order ${c.products.map((p) => p.name).join(", ")} online from Ammima's Masala, Chennai.`,
    alternates: { canonical: `/shop/${c.slug}` },
    openGraph: { images: c.products[0] ? [{ url: c.products[0].imagePath, alt: c.products[0].imageAlt }] : undefined },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const cats = await getCategories();
  const c = cats.find((x) => x.slug === category);
  if (!c) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-[3rem] leading-none">{c.name}</h1>
      <p className="mt-2 text-muted">{c.description}</p>
      <div className="mt-5 space-y-4"><SearchBox /><CategoryNav cats={cats} active={c.slug} /></div>
      <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {c.products.map((p, i) => <li key={p.id}><ProductCard p={p} priority={i === 0} headingLevel="h2" /></li>)}
      </ul>
    </div>
  );
}
