"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "./CartProvider";
import { ProductImage } from "@/components/ProductImage";
import { formatGrams, formatINR } from "@/lib/pricing";
import { QtyStepper } from "@/components/QtyStepper";

export function CartLines({ compact = false }: { compact?: boolean }) {
  const { quote, setQty, remove, swap, lines } = useCart();
  if (!quote) {
    return (
      <ul className="grid gap-3" aria-busy="true">
        {lines.map((l) => (
          <li key={l.variantId} className="h-24 animate-pulse rounded-xl bg-lavender-soft" />
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid divide-y divide-mauve/30">
      {quote.lines.map((l) => (
        <li key={l.variantId} className="grid grid-cols-[4.5rem_1fr] gap-4 py-4 first:pt-0">
          <Link href={`/products/${l.slug}`} className="relative aspect-square overflow-hidden rounded-lg bg-lavender-soft">
            <ProductImage slug={l.slug} name={l.name} imageId={l.imageId} sizes="72px" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/products/${l.slug}`} className="block font-semibold leading-snug hover:text-plum">
                  {l.name}
                </Link>
                <p className="text-sm text-ink-soft">{l.size} pack</p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums">{l.unitPaise != null ? formatINR(l.linePaise) : "—"}</p>
            </div>

            {l.freeGrams > 0 && (
              <div className="mt-2 rounded-lg bg-turmeric/15 px-3 py-2 text-sm">
                <span className="offer-badge mr-2">{formatGrams(l.freeGrams)} FREE</span>
                <span className="text-ink">
                  You pay for {formatGrams(l.grams * l.qty)}, you get {formatGrams(l.grams * l.qty + l.freeGrams)}.
                </span>
                <span className="mt-1 block text-ink-soft">Free item: {formatGrams(l.freeGrams)} {l.name}, ₹0</span>
              </div>
            )}

            {l.upgrade && !compact && (
              <button
                type="button"
                onClick={() => swap(l.variantId, l.upgrade!.variantId)}
                className="mt-2 text-left text-sm font-semibold text-plum underline decoration-lavender decoration-2 underline-offset-4 hover:decoration-plum"
              >
                Upgrade to 1kg and unlock an extra 200g FREE!
              </button>
            )}
            {l.upgrade && compact && (
              <p className="mt-2 text-sm">
                <button type="button" onClick={() => swap(l.variantId, l.upgrade!.variantId)} className="font-semibold text-plum underline underline-offset-4">
                  Upgrade to 1kg and unlock an extra 200g FREE!
                </button>
              </p>
            )}

            {l.problem && <p className="mt-2 text-sm font-medium text-chilli">{l.problem}</p>}

            <div className="mt-3 flex items-center justify-between">
              <QtyStepper value={l.qty} max={Math.max(1, Math.min(50, l.stock || 50))} onChange={(n) => setQty(l.variantId, n)} label={`Quantity of ${l.name} ${l.size}`} />
              <button type="button" onClick={() => remove(l.variantId)} className="text-sm text-ink-soft underline-offset-4 hover:text-chilli hover:underline">
                Remove
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CouponForm() {
  const { coupon, applyCoupon, quote } = useCart();
  const [code, setCode] = useState(coupon ?? "");
  const status = quote?.coupon;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        applyCoupon(code || null);
      }}
      className="grid gap-1.5"
    >
      <label htmlFor="coupon" className="text-sm font-semibold">
        Coupon code
      </label>
      <div className="flex gap-2">
        <input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="input min-h-11 uppercase"
          autoComplete="off"
          aria-describedby="coupon-status"
        />
        {coupon ? (
          <button type="button" className="btn btn-ghost min-h-11" onClick={() => { setCode(""); applyCoupon(null); }}>
            Remove
          </button>
        ) : (
          <button className="btn btn-ghost min-h-11" disabled={!code.trim()}>
            Apply
          </button>
        )}
      </div>
      <p id="coupon-status" className={`text-sm ${status?.applied ? "text-coriander" : "text-chilli"}`} aria-live="polite">
        {status ? (status.applied ? `${status.code}: ${status.message}` : status.message) : ""}
      </p>
    </form>
  );
}

export function CartTotals() {
  const { quote, loading } = useCart();
  if (!quote) return null;
  const row = "flex justify-between gap-4 tabular-nums";
  return (
    <dl className={`grid gap-2 text-sm transition-opacity ${loading ? "opacity-60" : ""}`} aria-live="polite">
      <div className={row}>
        <dt>Subtotal</dt>
        <dd>{formatINR(quote.subtotalPaise)}</dd>
      </div>
      {quote.freeGramsTotal > 0 && (
        <div className={row}>
          <dt>Free with 1kg packs ({formatGrams(quote.freeGramsTotal)})</dt>
          <dd>₹0</dd>
        </div>
      )}
      {quote.discountPaise > 0 && (
        <div className={`${row} text-coriander`}>
          <dt>Discount ({quote.coupon?.code})</dt>
          <dd>−{formatINR(quote.discountPaise)}</dd>
        </div>
      )}
      <div className={row}>
        <dt>Shipping</dt>
        <dd>{quote.shippingPaise === 0 ? "₹0" : formatINR(quote.shippingPaise)}</dd>
      </div>
      <div className={`${row} mt-2 border-t border-mauve/40 pt-3 text-base font-bold`}>
        <dt>Total payable</dt>
        <dd>{formatINR(quote.totalPaise)}</dd>
      </div>
    </dl>
  );
}
