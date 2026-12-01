"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { ProductCardData } from "@/lib/catalog";
import { CATEGORIES, PACK_SIZES, type OfferConfig } from "@/lib/pricing";
import { ProductCard } from "./ProductCard";

const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "name", label: "Name: A to Z" },
] as const;

export function Catalogue({ products, offer }: { products: ProductCardData[]; offer: OfferConfig }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [showFilters, setShowFilters] = useState(false);

  const q = params.get("q") ?? "";
  const cats = params.getAll("category");
  const pack = params.get("pack") ?? "";
  const min = params.get("min") ?? "";
  const max = params.get("max") ?? "";
  const sort = params.get("sort") ?? "featured";
  const inStock = params.get("stock") === "1";
  const offerOnly = params.get("offer") === "1";

  const update = (mut: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params.toString());
    mut(next);
    startTransition(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  const setParam = (k: string, v: string) => update((p) => (v ? p.set(k, v) : p.delete(k)));

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const minP = min ? Number(min) * 100 : null;
    const maxP = max ? Number(max) * 100 : null;
    const out = products.filter((p) => {
      if (term && !`${p.name} ${p.shortDescription}`.toLowerCase().includes(term)) return false;
      if (cats.length && !cats.includes(p.category)) return false;
      const vs = p.variants.filter((v) => !pack || v.size === pack);
      if (!vs.length) return false;
      if (inStock && !vs.some((v) => v.stock > 0)) return false;
      if (offerOnly && !(offer.enabled && vs.some((v) => v.size === offer.eligibleSize && v.stock > 0 && v.pricePaise != null))) return false;
      if (minP != null || maxP != null) {
        const ok = vs.some((v) => v.pricePaise != null && (minP == null || v.pricePaise >= minP) && (maxP == null || v.pricePaise <= maxP));
        if (!ok) return false;
      }
      return true;
    });
    const low = (p: ProductCardData) => Math.min(...p.variants.map((v) => v.pricePaise ?? Infinity));
    if (sort === "price-asc") out.sort((a, b) => low(a) - low(b));
    if (sort === "price-desc") out.sort((a, b) => (low(b) === Infinity ? -1 : low(b)) - (low(a) === Infinity ? -1 : low(a)));
    if (sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [products, q, cats, pack, min, max, sort, inStock, offerOnly, offer]);

  const activeCount = cats.length + (pack ? 1 : 0) + (min || max ? 1 : 0) + (inStock ? 1 : 0) + (offerOnly ? 1 : 0);
  const chip = (on: boolean) =>
    `inline-flex min-h-10 cursor-pointer items-center rounded-full border-[1.5px] px-4 text-sm font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-plum ${
      on ? "border-plum bg-plum text-white" : "border-mauve/60 bg-white hover:border-plum"
    }`;

  return (
    <div className="grid gap-10 lg:grid-cols-[16rem_1fr]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="flex items-center justify-between lg:hidden">
          <button type="button" className="btn btn-ghost" aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters((s) => !s)}>
            Filters{activeCount ? ` (${activeCount})` : ""}
          </button>
          <SortSelect sort={sort} onChange={(v) => setParam("sort", v === "featured" ? "" : v)} />
        </div>
        <div id="filters" className={`${showFilters ? "grid" : "hidden"} mt-6 gap-8 lg:mt-0 lg:grid`}>
          <div className="field">
            <label htmlFor="cat-search">Search</label>
            <input id="cat-search" type="search" className="input" defaultValue={q} placeholder="Ghee, paste, turmeric…" onChange={(e) => setParam("q", e.target.value)} />
          </div>

          <fieldset>
            <legend className="text-sm font-semibold">Category</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {CATEGORIES.map((c) => {
                const on = cats.includes(c.id);
                return (
                  <label key={c.id} className={chip(on)}>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={on}
                      onChange={() =>
                        update((p) => {
                          const next = on ? cats.filter((x) => x !== c.id) : [...cats, c.id];
                          p.delete("category");
                          next.forEach((x) => p.append("category", x));
                        })
                      }
                    />
                    {c.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold">Pack size</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {["", ...PACK_SIZES].map((s) => (
                <label key={s || "any"} className={chip(pack === s)}>
                  <input type="radio" name="pack" className="sr-only" checked={pack === s} onChange={() => setParam("pack", s)} />
                  {s || "Any"}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold">Price per pack (₹)</legend>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="sr-only" htmlFor="min-price">Minimum price</label>
              <input id="min-price" inputMode="numeric" className="input" placeholder="Min" defaultValue={min} onChange={(e) => setParam("min", e.target.value.replace(/\D/g, ""))} />
              <label className="sr-only" htmlFor="max-price">Maximum price</label>
              <input id="max-price" inputMode="numeric" className="input" placeholder="Max" defaultValue={max} onChange={(e) => setParam("max", e.target.value.replace(/\D/g, ""))} />
            </div>
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="text-sm font-semibold">Show only</legend>
            <label className="mt-3 flex items-center gap-3 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-plum" checked={inStock} onChange={(e) => setParam("stock", e.target.checked ? "1" : "")} />
              In stock
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-plum" checked={offerOnly} onChange={(e) => setParam("offer", e.target.checked ? "1" : "")} />
              Eligible for {offer.label} ({offer.eligibleSize})
            </label>
          </fieldset>

          {activeCount > 0 && (
            <button type="button" className="justify-self-start text-sm font-semibold text-plum underline underline-offset-4" onClick={() => startTransition(() => router.replace(pathname, { scroll: false }))}>
              Clear all filters
            </button>
          )}
        </div>
      </aside>

      <section aria-labelledby="results-heading">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h2 id="results-heading" className="font-sans text-sm font-semibold text-ink-soft" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? "product" : "products"}
          </h2>
          <div className="hidden lg:block">
            <SortSelect sort={sort} onChange={(v) => setParam("sort", v === "featured" ? "" : v)} />
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="rounded-3xl bg-lavender-soft px-6 py-16 text-center">
            <p className="font-display text-3xl">Nothing matches those filters</p>
            <p className="mt-2 text-ink-soft">Remove a filter or two to see more of the range.</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((p, i) => (
              <ProductCard key={p.id} product={p} offer={offer} priority={i < 3} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SortSelect({ sort, onChange }: { sort: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold">
      Sort
      <select className="input min-h-10 w-auto py-1.5" value={sort} onChange={(e) => onChange(e.target.value)}>
        {SORTS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}
