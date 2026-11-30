"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { cart } from "@/lib/cart-store";
import { formatINR } from "@/lib/money";
import { announce } from "./Announcer";
import type { CatalogGroup } from "@/lib/pricing";

type Props = {
  product: {
    id: number; name: string; image: string; href: string; isAvailable: boolean;
    variants: { id: number; label: string; pricePaise: number; bonusGrams: number; available: boolean; lowStock: number | null }[];
    groups: CatalogGroup[];
  };
};

export function DishConfigurator({ product }: Props) {
  const firstAvail = product.variants.find((v) => v.available) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstAvail?.id);
  const [selected, setSelected] = useState<Record<number, number[]>>(() =>
    Object.fromEntries(product.groups.map((g) => [g.id, g.options.filter((o) => o.isDefault && o.isAvailable).map((o) => o.id)])));
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const variant = product.variants.find((v) => v.id === variantId);
  const options = product.groups.flatMap((g) => g.options.filter((o) => selected[g.id]?.includes(o.id)));
  const unit = (variant?.pricePaise ?? 0) + options.reduce((s, o) => s + o.pricePaise, 0);
  const total = unit * qty;
  const groupsValid = product.groups.every((g) => (selected[g.id]?.length ?? 0) >= g.minSelect && (selected[g.id]?.length ?? 0) <= g.maxSelect);
  const canAdd = product.isAvailable && !!variant?.available && groupsValid;
  const totalLabel = useMemo(() => formatINR(total), [total]);

  const toggle = (g: CatalogGroup, optId: number) => {
    setSelected((s) => {
      const cur = s[g.id] ?? [];
      if (g.maxSelect === 1) return { ...s, [g.id]: cur.includes(optId) && g.minSelect === 0 ? [] : [optId] };
      return { ...s, [g.id]: cur.includes(optId) ? cur.filter((x) => x !== optId) : [...cur, optId].slice(0, g.maxSelect) };
    });
    setAdded(false);
  };

  const add = () => {
    if (!canAdd || !variant) return;
    cart.add({
      productId: product.id, variantId: variant.id, optionIds: options.map((o) => o.id), quantity: qty,
      name: product.name, variantLabel: variant.label, modifierLabels: options.map((o) => o.label), unitPricePaise: unit, image: product.image, href: product.href,
    });
    setAdded(true);
    announce(`Added ${qty} × ${product.name}, ${variant.label}, to your cart. Cart now has ${cart.count(cart.get())} items.`);
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); add(); }} aria-label={`Customise ${product.name}`}>
      <fieldset>
        <legend>Size</legend>
        <div className="choices">
          {product.variants.map((v) => (
            <label key={v.id} className="choice">
              <input type="radio" name="variant" value={v.id} checked={variantId === v.id} disabled={!v.available}
                onChange={() => { setVariantId(v.id); setAdded(false); }} />
              <span className="choice-label">{v.label}
                {!v.available ? <small>Sold out</small> : v.lowStock ? <small>Only {v.lowStock} left</small> : v.bonusGrams ? <small>Includes {v.bonusGrams} g extra, free</small> : null}
              </span>
              <span className="choice-price">{formatINR(v.pricePaise)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {product.groups.map((g) => (
        <fieldset key={g.id}>
          <legend>{g.name} <span className="muted">{g.minSelect > 0 ? "(required)" : "(optional)"}</span></legend>
          <div className="choices">
            {g.options.map((o) => (
              <label key={o.id} className="choice">
                <input type={g.maxSelect === 1 && g.minSelect === 1 ? "radio" : "checkbox"} name={`g${g.id}`} value={o.id}
                  checked={selected[g.id]?.includes(o.id) ?? false} disabled={!o.isAvailable} onChange={() => toggle(g, o.id)} />
                <span className="choice-label">{o.label}{!o.isAvailable && <small>Unavailable</small>}</span>
                <span className="choice-price">{o.pricePaise ? `+${formatINR(o.pricePaise)}` : "Free"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <fieldset>
        <legend id="qty-label">Quantity</legend>
        <div className="qty" role="group" aria-labelledby="qty-label">
          <button type="button" onClick={() => { setQty((q) => Math.max(1, q - 1)); setAdded(false); }} disabled={qty <= 1} aria-label="Decrease quantity">−</button>
          <output aria-live="polite" aria-label={`Quantity ${qty}`}>{qty}</output>
          <button type="button" onClick={() => { setQty((q) => Math.min(20, q + 1)); setAdded(false); }} disabled={qty >= 20} aria-label="Increase quantity">+</button>
        </div>
      </fieldset>

      <div className="buy-bar">
        <button type="submit" className="btn btn-primary btn-lg" disabled={!canAdd} aria-describedby="running-total">
          {canAdd ? <>Add to cart · <span id="running-total" aria-live="polite">{totalLabel}</span></> : "Sold out"}
        </button>
        {added && <Link href="/cart" className="btn btn-secondary btn-lg">View cart</Link>}
      </div>
      {added && <p className="alert alert-ok" style={{ marginTop: 12 }}>Added to your cart. <Link href="/menu">Keep shopping</Link> or <Link href="/checkout">check out</Link>.</p>}
    </form>
  );
}
