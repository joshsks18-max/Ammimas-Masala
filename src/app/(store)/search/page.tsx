import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { SearchBox } from "@/components/search-box";
import { getCategories } from "@/lib/catalog";

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ");

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").slice(0, 60).trim();
  const cats = await getCategories();
  const words = norm(q).split(/\s+/).filter(Boolean);
  const hits = words.length
    ? cats.flatMap((c) => c.products.map((p) => ({ p, text: norm(`${p.name} ${p.shortDesc} ${c.name}`) }))).filter(({ text }) => words.every((w) => text.includes(w))).map(({ p }) => p)
    : [];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-[3rem] leading-none">Search</h1>
      <div className="mt-5"><SearchBox q={q} /></div>
      {q && (
        <p className="mt-6 text-muted" role="status">
          {hits.length ? `${hits.length} ${hits.length === 1 ? "product matches" : "products match"} “${q}”.` : <>Nothing matches &ldquo;{q}&rdquo;. Try a shorter word, or <Link href="/shop" className="font-semibold text-leaf underline">see everything</Link>.</>}
        </p>
      )}
      <ul className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {hits.map((p) => <li key={p.id}><ProductCard p={p} headingLevel="h2" /></li>)}
      </ul>
    </div>
  );
}
