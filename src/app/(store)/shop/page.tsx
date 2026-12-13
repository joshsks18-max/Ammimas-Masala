import type { Metadata } from "next";
import { CategoryNav } from "@/components/category-nav";
import { ProductCard } from "@/components/product-card";
import { SearchBox } from "@/components/search-box";
import { getCategories } from "@/lib/catalog";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Shop ghee, idli podi, masalas and pastes",
  description: "Order Ammima's Ghee, Curry Leaf Idli Podi, All in One Masala, Signature Chilli Powder, turmeric and pastes in 500 g and 1 kg. Delivered across India from Chennai.",
  alternates: { canonical: "/shop" },
};

export default async function Shop() {
  const cats = await getCategories();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-[3rem] leading-none">Shop</h1>
      <p className="mt-2 text-muted">Every item comes in 500 g and 1 kg, prepared after you order.</p>
      <div className="mt-5 space-y-4"><SearchBox /><CategoryNav cats={cats} /></div>
      {cats.filter((c) => c.products.length).map((c, ci) => (
        <section key={c.id} aria-labelledby={`cat-${c.slug}`} className="mt-12">
          <h2 id={`cat-${c.slug}`} className="text-[2rem]">{c.name}</h2>
          <div className="rule-brass mt-2" />
          <ul className="mt-5 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {c.products.map((p, i) => <li key={p.id}><ProductCard p={p} priority={ci === 0 && i === 0} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
