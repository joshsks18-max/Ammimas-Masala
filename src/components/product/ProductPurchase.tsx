"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProductCardData } from "@/lib/catalog";
import { formatGrams, formatINR, type OfferConfig } from "@/lib/pricing";
import { productImageSrc } from "@/components/ProductImage";
import { QtyStepper } from "@/components/QtyStepper";
import { PincodeChecker } from "@/components/PincodeChecker";
import { track } from "@/lib/analytics";
import { PackSizePicker } from "./PackSizePicker";
import { stockLabel, usePurchase } from "./usePurchase";

const Viewer = dynamic(() => import("@/components/three/ProductViewer"), { ssr: false, loading: () => null });

function canUseWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function ProductPurchase({
  product,
  offer,
  modelId,
  gallery,
}: {
  product: ProductCardData;
  offer: OfferConfig;
  modelId: string | null;
  gallery: string[];
}) {
  const p = usePurchase(product);
  const v = p.variant;
  const stock = stockLabel(v);
  const showOffer = offer.enabled && v?.size === offer.eligibleSize;
  const images = [productImageSrc(product.slug, product.imageId), ...gallery.map((id) => `/api/media/${id}`)];
  const [view, setView] = useState<"3d" | number>(0);
  const [gl, setGl] = useState(false);

  useEffect(() => {
    const ok = canUseWebGL();
    setGl(ok);
    if (ok) setView("3d");
    track("view_item", {
      value: (product.variants[0]?.pricePaise ?? 0) / 100,
      items: [{ item_id: String(product.id), item_name: product.name }],
    });
  }, [product]);

  return (
    <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <div>
        <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-gradient-to-b from-lavender-soft to-lavender">
          {view === "3d" && gl ? (
            <>
              <Viewer
                slug={product.slug}
                name={product.name}
                modelUrl={modelId ? `/api/media/${modelId}` : null}
                sizeText={v?.size ?? ""}
                showFree={showOffer}
                freeText={`${formatGrams(offer.freeGrams)} FREE`}
              />
              <p className="pointer-events-none absolute bottom-4 left-0 right-0 text-center text-xs font-semibold text-plum-deep/70">
                Drag to turn the jar{modelId ? "" : ". Illustrative mockup"}
              </p>
            </>
          ) : (
            <Image src={images[typeof view === "number" ? view : 0]} alt={`${product.name}${product.imageId ? "" : ", illustrative mockup"}`} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-contain p-8" />
          )}
          {showOffer && (
            <span className="offer-badge absolute right-4 top-4 text-sm" aria-hidden="true">
              {offer.label}
            </span>
          )}
        </div>
        <div className="mt-4 flex gap-3" role="tablist" aria-label="Product views">
          {gl && (
            <button
              type="button"
              role="tab"
              aria-selected={view === "3d"}
              onClick={() => setView("3d")}
              className={`grid h-20 w-20 place-items-center rounded-2xl border-2 bg-white text-sm font-bold ${view === "3d" ? "border-plum text-plum" : "border-transparent text-ink-soft"}`}
            >
              360°
            </button>
          )}
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              role="tab"
              aria-selected={view === i}
              onClick={() => setView(i)}
              className={`relative h-20 w-20 overflow-hidden rounded-2xl border-2 bg-lavender-soft ${view === i ? "border-plum" : "border-transparent"}`}
            >
              <Image src={src} alt={`View ${i + 1}`} fill sizes="80px" className="object-contain p-1.5" />
            </button>
          ))}
        </div>
      </div>

      <div className="lg:pt-4">
        <h1 className="text-[clamp(2.6rem,5vw,4rem)] leading-[1]">{product.name}</h1>
        <p className="mt-4 text-lg leading-relaxed text-ink-soft">{product.shortDescription}</p>

        <div className="mt-8">
          <PackSizePicker
            variants={product.variants}
            value={p.variantId}
            onChange={p.setVariantId}
            eligibleSize={offer.enabled ? offer.eligibleSize : null}
            offerLabel={offer.label}
            name={product.name}
          />
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            {v?.pricePaise != null ? (
              <>
                <p className="text-3xl font-bold tabular-nums">{formatINR(v.pricePaise * p.qty)}</p>
                {v.mrpPaise != null && <p className="text-sm text-ink-soft">MRP {formatINR(v.mrpPaise)} per pack (incl. of all taxes)</p>}
              </>
            ) : (
              <p className="text-xl font-semibold text-ink-soft">Price coming soon</p>
            )}
            <p className={`mt-1 text-sm font-semibold ${stock.tone === "out" ? "text-chilli" : stock.tone === "low" ? "text-[#9a6a00]" : "text-coriander"}`}>{stock.text}</p>
          </div>
          <QtyStepper value={p.qty} onChange={p.setQty} max={Math.max(1, Math.min(50, v?.stock ?? 1))} label={`Quantity of ${product.name}`} />
        </div>

        <div aria-live="polite">
          {showOffer && v && (
            <dl className="mt-6 grid grid-cols-3 gap-2 rounded-2xl bg-turmeric/15 p-4 text-center">
              <div>
                <dt className="text-xs font-semibold text-ink-soft">You buy</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">{formatGrams(v.grams * p.qty)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-ink-soft">Free</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums text-chilli">{formatGrams(offer.freeGrams * p.qty)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-ink-soft">You get</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">{formatGrams(v.grams * p.qty + offer.freeGrams * p.qty)}</dd>
              </div>
            </dl>
          )}
          {!showOffer && offer.enabled && (
            <p className="mt-6 text-sm text-ink-soft">
              Choose {offer.eligibleSize} to get {formatGrams(offer.freeGrams)} extra, free.
            </p>
          )}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button type="button" className="btn btn-ghost min-h-12" onClick={p.addToCart} disabled={Boolean(p.blocker)}>
            Add to cart
          </button>
          <button type="button" className="btn btn-primary min-h-12" onClick={p.buyNow} disabled={Boolean(p.blocker)}>
            Buy now
          </button>
        </div>
        {p.blocker && (
          <p className="mt-3 text-sm text-ink-soft">
            {p.blocker}{" "}
            {v?.pricePaise == null && (
              <Link href="/contact" className="font-semibold text-plum underline underline-offset-2">
                Contact us
              </Link>
            )}
          </p>
        )}

        <div className="mt-10 border-t border-mauve/30 pt-8">
          <PincodeChecker grams={(v?.grams ?? 500) * p.qty} id="pdp-pin" />
        </div>
      </div>
    </div>
  );
}
