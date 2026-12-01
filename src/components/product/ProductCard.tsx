"use client";

import Link from "next/link";
import { useRef } from "react";
import type { ProductCardData } from "@/lib/catalog";
import { categoryLabel, formatGrams, formatINR, type OfferConfig } from "@/lib/pricing";
import { ProductImage } from "@/components/ProductImage";
import { QtyStepper } from "@/components/QtyStepper";
import { PackSizePicker } from "./PackSizePicker";
import { stockLabel, usePurchase } from "./usePurchase";

export function ProductCard({ product, offer, priority }: { product: ProductCardData; offer: OfferConfig; priority?: boolean }) {
  const p = usePurchase(product);
  const v = p.variant;
  const stock = stockLabel(v);
  const showOffer = offer.enabled && v?.size === offer.eligibleSize;
  const tilt = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !tilt.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = tilt.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    tilt.current.style.transform = `perspective(700px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateZ(0)`;
  };
  const reset = () => tilt.current && (tilt.current.style.transform = "");

  return (
    <article className="group flex flex-col rounded-[1.5rem] bg-white p-4 shadow-[0_1px_0_rgba(86,61,103,0.08),0_18px_40px_-28px_rgba(59,41,72,0.45)] sm:p-5">
      <Link
        href={`/products/${product.slug}`}
        className="relative block overflow-hidden rounded-2xl bg-gradient-to-b from-lavender-soft to-lavender/70"
        onPointerMove={onMove}
        onPointerLeave={reset}
      >
        <div ref={tilt} className="relative aspect-[4/4.2] transition-transform duration-300 ease-out will-change-transform">
          <ProductImage slug={product.slug} name={product.name} imageId={product.imageId} priority={priority} className="object-contain p-4" />
        </div>
        {offer.enabled && (
          <span className="offer-badge absolute left-3 top-3">{offer.label} on {offer.eligibleSize}</span>
        )}
      </Link>

      <div className="mt-5 flex flex-1 flex-col">
        <p className="text-xs font-semibold text-ink-soft">{categoryLabel(product.category)}</p>
        <h3 className="mt-1 text-[1.75rem] leading-[1.05]">
          <Link href={`/products/${product.slug}`} className="hover:text-plum">
            {product.name}
          </Link>
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{product.shortDescription}</p>

        <div className="mt-5">
          <PackSizePicker
            variants={product.variants}
            value={p.variantId}
            onChange={p.setVariantId}
            eligibleSize={offer.enabled ? offer.eligibleSize : null}
            offerLabel={offer.label}
            name={product.name}
          />
        </div>

        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            {v?.pricePaise != null ? (
              <p className="text-2xl font-bold tabular-nums">
                {formatINR(v.pricePaise * p.qty)}
                {v.mrpPaise && v.mrpPaise > v.pricePaise && (
                  <s className="ml-2 text-sm font-medium text-ink-soft">{formatINR(v.mrpPaise * p.qty)}</s>
                )}
              </p>
            ) : (
              <p className="text-base font-semibold text-ink-soft">Price coming soon</p>
            )}
            <p className={`text-xs font-semibold ${stock.tone === "out" ? "text-chilli" : stock.tone === "low" ? "text-[#9a6a00]" : "text-coriander"}`}>{stock.text}</p>
          </div>
          <QtyStepper value={p.qty} onChange={p.setQty} max={Math.max(1, Math.min(50, v?.stock ?? 1))} label={`Quantity of ${product.name}`} />
        </div>

        {showOffer && v && (
          <p className="mt-3 rounded-lg bg-turmeric/15 px-3 py-2 text-sm">
            You get {formatGrams(v.grams * p.qty + offer.freeGrams * p.qty)}: {formatGrams(v.grams * p.qty)} paid + {formatGrams(offer.freeGrams * p.qty)} free.
          </p>
        )}

        <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
          <button type="button" className="btn btn-ghost" onClick={p.addToCart} disabled={Boolean(p.blocker)}>
            Add to cart
          </button>
          <button type="button" className="btn btn-primary" onClick={p.buyNow} disabled={Boolean(p.blocker)}>
            Buy now
          </button>
        </div>
        {p.blocker && v?.pricePaise == null && (
          <p className="mt-2 text-xs text-ink-soft">
            {p.blocker}{" "}
            <Link href="/contact" className="font-semibold text-plum underline underline-offset-2">
              Contact us
            </Link>
          </p>
        )}
      </div>
    </article>
  );
}
