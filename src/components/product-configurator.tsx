"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { formatINR } from "@/lib/money";
import { cart, cartCount } from "./cart-store";
import { announce } from "./announcer";

export interface ConfigVariant { id: string; label: string; pricePaise: number; bonusGrams: number; available: "IN_STOCK" | "LOW" | "SOLD_OUT"; stockQty: number | null }
export interface ConfigGroup { id: string; name: string; minSelect: number; maxSelect: number; options: { id: string; name: string; priceDeltaPaise: number; isDefault: boolean }[] }

export function ProductConfigurator(props: { slug: string; name: string; image: string; variants: ConfigVariant[]; groups: ConfigGroup[]; canOrder: boolean; closedReason: string | null }) {
  const uid = useId();
  const firstAvailable = props.variants.find((v) => v.available !== "SOLD_OUT");
  const [variantId, setVariantId] = useState(firstAvailable?.id ?? props.variants[0]?.id);
  const [picks, setPicks] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(props.groups.map((g) => [g.id, g.options.filter((o) => o.isDefault).map((o) => o.id).slice(0, g.maxSelect)])),
  );
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState<string | null>(null);

  const variant = props.variants.find((v) => v.id === variantId)!;
  const optionIds = Object.values(picks).flat();
  const modsPerUnit = props.groups.flatMap((g) => g.options).filter((o) => optionIds.includes(o.id)).reduce((s, o) => s + o.priceDeltaPaise, 0);
  const unit = variant.pricePaise + modsPerUnit;
  const total = unit * qty;
  const maxQty = Math.min(20, variant.stockQty ?? 20);
  const missing = props.groups.find((g) => (picks[g.id]?.length ?? 0) < g.minSelect);
  const soldOut = variant.available === "SOLD_OUT";
  const disabled = soldOut || !props.canOrder || !!missing;

  const optionLabels = props.groups.flatMap((g) => g.options.filter((o) => optionIds.includes(o.id)).map((o) => o.name));

  function toggle(g: ConfigGroup, optId: string) {
    setPicks((p) => {
      const cur = p[g.id] ?? [];
      if (g.maxSelect === 1) return { ...p, [g.id]: g.minSelect === 0 && cur[0] === optId ? [] : [optId] };
      return { ...p, [g.id]: cur.includes(optId) ? cur.filter((x) => x !== optId) : [...cur, optId].slice(0, g.maxSelect) };
    });
  }

  function add() {
    cart.add({ variantId, optionIds, quantity: qty, name: props.name, variantLabel: variant.label, optionLabels, image: props.image, slug: props.slug, unitPricePaise: unit });
    const n = cartCount(cart.get());
    const msg = `Added ${qty} × ${props.name}, ${variant.label}, to your bag. Bag now has ${n} ${n === 1 ? "item" : "items"}.`;
    setAdded(msg);
    announce(msg);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!disabled) add(); }} className="space-y-6" aria-describedby={`${uid}-total`}>
      <fieldset>
        <legend className="label text-base">Pack size</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {props.variants.map((v) => (
            <label key={v.id} className={`relative flex min-h-14 cursor-pointer flex-col justify-center rounded-2xl border-2 px-3 py-2 has-[:checked]:border-leaf has-[:checked]:bg-leaf-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-leaf ${v.available === "SOLD_OUT" ? "cursor-not-allowed border-line opacity-60" : "border-line"}`}>
              <input type="radio" name="variant" value={v.id} checked={variantId === v.id} disabled={v.available === "SOLD_OUT"} onChange={() => { setVariantId(v.id); setQty(1); setAdded(null); }} className="sr-only" />
              <span className="font-semibold">{v.label}</span>
              <span className="text-sm">{formatINR(v.pricePaise)}</span>
              <span className={`text-xs font-medium ${v.available === "SOLD_OUT" ? "text-chilli" : v.available === "LOW" ? "text-brass-deep" : "text-leaf"}`}>
                {v.available === "SOLD_OUT" ? "Sold out" : v.available === "LOW" ? `Only ${v.stockQty} left` : "In stock"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {props.groups.map((g) => {
        const single = g.maxSelect === 1;
        return (
          <fieldset key={g.id}>
            <legend className="label text-base">
              {g.name} {g.minSelect > 0 ? <span className="text-sm font-normal text-muted">(required)</span> : <span className="text-sm font-normal text-muted">(optional)</span>}
            </legend>
            <div className="flex flex-wrap gap-2">
              {g.options.map((o) => (
                <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-line px-4 py-1 has-[:checked]:border-leaf has-[:checked]:bg-leaf-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-leaf">
                  <input type={single && g.minSelect > 0 ? "radio" : "checkbox"} name={`g-${g.id}`} checked={picks[g.id]?.includes(o.id) ?? false} onChange={() => toggle(g, o.id)} className="h-4 w-4 accent-[#2f4a2c]" />
                  <span>{o.name}</span>
                  {o.priceDeltaPaise > 0 && <span className="text-sm text-muted">+{formatINR(o.priceDeltaPaise)}</span>}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor={`${uid}-qty`} className="label">Quantity</label>
          <div className="flex items-center rounded-full border-2 border-line bg-paper">
            <button type="button" className="h-12 w-12 text-xl font-bold disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">−</button>
            <input id={`${uid}-qty`} inputMode="numeric" className="h-12 w-12 bg-transparent text-center text-lg font-semibold" value={qty} onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, "") || "1", 10); setQty(Math.max(1, Math.min(maxQty, n))); }} aria-describedby={`${uid}-qtyhelp`} />
            <button type="button" className="h-12 w-12 text-xl font-bold disabled:opacity-40" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} aria-label="Increase quantity">+</button>
          </div>
          <p id={`${uid}-qtyhelp`} className="sr-only">Up to {maxQty}</p>
        </div>
        <div className="flex-1">
          <p className="text-sm text-muted">Total</p>
          <output id={`${uid}-total`} className="block font-display text-3xl font-semibold" data-testid="running-total">{formatINR(total)}</output>
          {modsPerUnit > 0 && <p className="text-xs text-muted">{formatINR(variant.pricePaise)} + {formatINR(modsPerUnit)} add-ons, × {qty}</p>}
        </div>
      </div>

      {!props.canOrder && props.closedReason && <p className="rounded-xl bg-chilli/10 p-3 text-sm text-chilli" role="note">{props.closedReason}</p>}
      {missing && <p className="text-sm text-chilli">Choose an option for {missing.name}.</p>}
      <button type="submit" className="btn btn-primary w-full text-lg sm:w-auto sm:px-10" disabled={disabled} data-testid="add-to-cart">
        {soldOut ? "Sold out" : `Add to bag, ${formatINR(total)}`}
      </button>
      {added && (
        <p className="flex flex-wrap items-center gap-3 rounded-xl bg-leaf-soft p-3 text-sm text-leaf">
          <span>✓ {added}</span>
          <Link href="/cart" className="font-semibold underline">View bag and check out</Link>
        </p>
      )}
    </form>
  );
}
