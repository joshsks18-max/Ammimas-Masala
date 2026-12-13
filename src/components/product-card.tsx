import Image from "next/image";
import Link from "next/link";
import { formatINR } from "@/lib/money";
import { variantAvailability } from "@/lib/catalog";

interface Props {
  p: { slug: string; name: string; shortDesc: string; imagePath: string; imageAlt: string; variants: { label: string; pricePaise: number; soldOut: boolean; stockQty: number | null; active: boolean }[] };
  headingLevel?: "h2" | "h3";
  priority?: boolean;
}

export function ProductCard({ p, headingLevel = "h3", priority = false }: Props) {
  const H = headingLevel;
  const allOut = p.variants.every((v) => variantAvailability(v) === "SOLD_OUT");
  return (
    <article className="group relative flex h-full flex-col">
      <div className="overflow-hidden rounded-[1.5rem] bg-paper">
        <Image src={p.imagePath} alt={p.imageAlt} width={480} height={360} priority={priority} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className={`aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02] ${allOut ? "grayscale" : ""}`} />
      </div>
      <H className="mt-3 font-display text-[1.45rem] font-semibold leading-tight">
        <Link href={`/products/${p.slug}`} className="after:absolute after:inset-0 group-hover:text-leaf">{p.name}</Link>
      </H>
      <p className="mt-1 text-sm text-muted">{p.shortDesc}</p>
      <dl className="tabular mt-3 flex gap-5 border-t border-brass/40 pt-2 text-sm">
        {p.variants.map((v) => {
          const out = variantAvailability(v) === "SOLD_OUT";
          return (
            <div key={v.label} className="flex gap-1.5">
              <dt className="text-muted">{v.label}</dt>
              <dd className={out ? "text-chilli" : "font-semibold"}>{out ? "Sold out" : formatINR(v.pricePaise)}</dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}
