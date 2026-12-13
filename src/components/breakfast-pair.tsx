"use client";
// Hero pair: ghee + curry leaf idli podi. Each keeps its own retail price; nothing is discounted.
// The hotspots on the plate are real buttons that move focus to the matching pack choice.
import Image from "next/image";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { formatINR } from "@/lib/money";
import { cart, cartCount } from "./cart-store";
import { announce } from "./announcer";
import { BreakfastPlate } from "./breakfast-plate";

export interface PairVariant { id: string; label: string; pricePaise: number; soldOut: boolean }
export interface PairProduct { slug: string; name: string; image: string; variants: PairVariant[] }
type Which = "ghee" | "podi";

export function BreakfastPair(props: {
  ghee: PairProduct;
  podi: PairProduct;
  canOrder: boolean;
  photo: { src: string; alt: string; width: number; height: number; hotspots: Record<Which, [number, number]> } | null;
  children: React.ReactNode; // the headline block
}) {
  const uid = useId();
  const pick = (p: PairProduct) => (p.variants.find((v) => !v.soldOut) ?? p.variants[0])?.id;
  const [sel, setSel] = useState<Record<Which, string | undefined>>({ ghee: pick(props.ghee), podi: pick(props.podi) });
  const [lit, setLit] = useState<Which | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const rows = { ghee: useRef<HTMLFieldSetElement>(null), podi: useRef<HTMLFieldSetElement>(null) };

  const chosen = (w: Which) => props[w].variants.find((v) => v.id === sel[w]);
  const g = chosen("ghee");
  const p = chosen("podi");
  const available = !!g && !!p && !g.soldOut && !p.soldOut;
  const total = (g?.pricePaise ?? 0) + (p?.pricePaise ?? 0);

  function jump(w: Which) {
    setLit(w);
    const el = rows[w].current;
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    (el?.querySelector<HTMLInputElement>("input:checked:not(:disabled)") ?? el?.querySelector<HTMLInputElement>("input:not(:disabled)"))?.focus();
  }

  function addBoth() {
    if (!g || !p) return;
    for (const [prod, v] of [[props.ghee, g], [props.podi, p]] as const)
      cart.add({ variantId: v.id, optionIds: [], quantity: 1, name: prod.name, variantLabel: v.label, optionLabels: [], image: prod.image, slug: prod.slug, unitPricePaise: v.pricePaise });
    const n = cartCount(cart.get());
    const msg = `Added ${props.ghee.name} ${g.label} and ${props.podi.name} ${p.label} to your bag. Bag now has ${n} ${n === 1 ? "item" : "items"}.`;
    setDone(msg);
    announce(msg);
  }

  const spots: Record<Which, [number, number]> = props.photo?.hotspots ?? { ghee: [71, 13], podi: [30, 80] };

  return (
    <div className="grid gap-x-12 gap-y-5 [grid-template-areas:'head'_'plate'_'panel'] md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:[grid-template-areas:'head_plate'_'panel_plate']">
      <div className="[grid-area:head] md:self-end">{props.children}</div>
      <div className="relative mx-auto aspect-square w-full max-w-[18rem] [grid-area:plate] sm:max-w-[22rem] md:max-w-[34rem] md:self-center">
        {props.photo ? (
          <Image src={props.photo.src} alt={props.photo.alt} width={props.photo.width} height={props.photo.height} priority sizes="(min-width: 768px) 55vw, 90vw" className="h-full w-full rounded-full object-cover" />
        ) : (
          <BreakfastPlate />
        )}
        {(["ghee", "podi"] as const).map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => jump(w)}
            aria-controls={`${uid}-${w}`}
            className={`hotspot-intro absolute flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border-2 border-brass bg-paper/95 py-1 pl-1.5 pr-3.5 text-sm font-semibold shadow-sm transition-colors hover:bg-brass-soft ${lit === w ? "bg-brass-soft" : ""}`}
            style={{ left: `${spots[w][0]}%`, top: `${spots[w][1]}%` }}
          >
            <span aria-hidden="true" className={`h-6 w-6 rounded-full border-2 border-paper ${w === "ghee" ? "bg-ghee" : "bg-podi"}`} />
            {w === "ghee" ? "Ghee" : "Podi"}
            <span className="sr-only">: choose a pack size</span>
          </button>
        ))}
      </div>

      <div className="[grid-area:panel] md:self-start">
        <div className="rounded-[1.75rem] border border-line bg-paper p-4 sm:p-6">
          <h2 className="font-display text-[1.75rem] leading-tight">Ghee and idli podi</h2>
          <p className="mt-1 text-sm text-muted">Pick a size for each. Both are charged at their own prices.</p>

          <div className="mt-4 space-y-3">
            {(["ghee", "podi"] as const).map((w) => {
              const prod = props[w];
              return (
                <fieldset
                  key={w}
                  id={`${uid}-${w}`}
                  ref={rows[w]}
                  className={`rounded-2xl border p-3 transition-colors ${lit === w ? "border-brass bg-brass-soft/40" : "border-line"}`}
                >
                  <legend className="sr-only">{prod.name} pack size</legend>
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/products/${prod.slug}`} className="font-display text-xl font-semibold underline-offset-4 hover:underline">{prod.name}</Link>
                    <span aria-hidden="true" className={`h-3 w-3 shrink-0 rounded-full ${w === "ghee" ? "bg-ghee" : "bg-podi"}`} />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {prod.variants.map((v) => (
                      <label
                        key={v.id}
                        className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-xl border-2 px-3 has-[:checked]:border-leaf has-[:checked]:bg-leaf-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-leaf ${v.soldOut ? "cursor-not-allowed border-line opacity-60" : "border-line bg-white/60"}`}
                      >
                        <input type="radio" name={`${uid}-${w}`} value={v.id} checked={sel[w] === v.id} disabled={v.soldOut} onChange={() => { setSel((s) => ({ ...s, [w]: v.id })); setDone(null); }} className="sr-only" data-testid={`pair-${w}-${v.label.replace(/\s/g, "")}`} />
                        <span className="font-semibold">{v.label}</span>
                        <span className="tabular text-sm">{v.soldOut ? "Sold out" : formatINR(v.pricePaise)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="block text-sm text-muted">Together</span>
              <output className="tabular font-display text-[2rem] font-semibold leading-none" data-testid="pair-total" aria-live="polite">{formatINR(total)}</output>
            </p>
            <button type="button" onClick={addBoth} disabled={!available || !props.canOrder} className="btn btn-primary px-7" data-testid="pair-add">
              {available ? "Add both to bag" : "One of these is sold out"}
            </button>
          </div>
          {done && (
            <p className="mt-3 rounded-xl bg-leaf-soft p-3 text-sm text-leaf">
              {done} <Link href="/cart" className="font-semibold underline">Go to bag</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
