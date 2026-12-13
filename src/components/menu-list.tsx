// The catalogue set like the printed menu: name, leader dots, then one price column per pack size.
import Link from "next/link";
import { formatINR } from "@/lib/money";
import { variantAvailability } from "@/lib/catalog";

type V = { key: string; label: string; pricePaise: number; soldOut: boolean; stockQty: number | null; active: boolean };
type P = { id: string; slug: string; name: string; shortDesc: string; variants: V[] };
type C = { id: string; slug: string; name: string; products: P[] };

const SIZES = [["500g", "500 g"], ["1kg", "1 kg"]] as const;

export function MenuList({ cats, headingLevel = "h3" }: { cats: C[]; headingLevel?: "h2" | "h3" }) {
  const H = headingLevel;
  return (
    <div className="space-y-10">
      {cats.filter((c) => c.products.length).map((c) => (
        <section key={c.id} aria-labelledby={`menu-${c.slug}`}>
          <div className="flex items-end justify-between gap-4">
            <H id={`menu-${c.slug}`} className="font-display text-[1.9rem]">{c.name}</H>
            <div aria-hidden="true" className="hidden w-[11.5rem] grid-cols-2 text-right text-sm text-muted sm:grid">
              {SIZES.map(([, l]) => <span key={l}>{l}</span>)}
            </div>
          </div>
          <div className="rule-brass mt-2" />
          <ul>
            {c.products.map((p) => (
              <li key={p.id} className="border-b border-line/70 py-3.5 last:border-0">
                <div className="flex flex-wrap items-baseline sm:flex-nowrap">
                  <Link href={`/products/${p.slug}`} className="font-display text-[1.35rem] font-semibold leading-snug underline-offset-4 hover:text-leaf hover:underline">{p.name}</Link>
                  <span aria-hidden="true" className="menu-leader hidden sm:block" />
                  <dl className="tabular mt-1 grid w-full grid-cols-2 gap-x-3 text-[0.95rem] sm:mt-0 sm:w-[11.5rem] sm:shrink-0 sm:text-right">
                    {SIZES.map(([key, label]) => {
                      const v = p.variants.find((x) => x.key === key);
                      const out = v && variantAvailability(v) === "SOLD_OUT";
                      return (
                        <div key={key} className="flex gap-1.5 sm:block">
                          <dt className="text-muted sm:sr-only">{label}</dt>
                          <dd className={out ? "text-chilli" : "font-semibold"}>{!v ? "Not offered" : out ? "Sold out" : formatINR(v.pricePaise)}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
                <p className="mt-0.5 text-sm text-muted">{p.shortDesc}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
