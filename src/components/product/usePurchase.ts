"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { track } from "@/lib/analytics";
import type { ProductCardData } from "@/lib/catalog";

export type CardVariant = ProductCardData["variants"][number];

export function stockLabel(v: CardVariant | undefined) {
  if (!v) return { text: "Unavailable", tone: "out" as const };
  if (v.stock <= 0) return { text: "Out of stock", tone: "out" as const };
  if (v.stock <= 5) return { text: `Only ${v.stock} left`, tone: "low" as const };
  return { text: "In stock", tone: "in" as const };
}

export function usePurchase(p: ProductCardData, initialSize?: string) {
  const { add } = useCart();
  const router = useRouter();
  const sellable = (v: CardVariant) => v.pricePaise != null && v.stock > 0;
  const defaultVariant =
    p.variants.find((v) => v.size === initialSize) ?? p.variants.find(sellable) ?? p.variants[0];
  const [variantId, setVariantId] = useState<number | undefined>(defaultVariant?.id);
  const [qty, setQty] = useState(1);
  const variant = useMemo(() => p.variants.find((v) => v.id === variantId), [p.variants, variantId]);

  const blocker = !variant
    ? "Choose a pack size."
    : variant.pricePaise == null
      ? "Price coming soon. Message us to order."
      : variant.stock <= 0
        ? "Out of stock in this size."
        : null;

  const item = () => ({
    item_id: String(variant!.id),
    item_name: p.name,
    item_variant: variant!.size,
    price: (variant!.pricePaise ?? 0) / 100,
    quantity: qty,
  });

  return {
    variant,
    variantId,
    setVariantId: (id: number) => {
      setVariantId(id);
      setQty(1);
    },
    qty,
    setQty: (n: number) => setQty(Math.max(1, Math.min(n, variant?.stock || 1, 50))),
    blocker,
    addToCart: () => {
      if (blocker || !variant) return;
      add(variant.id, qty);
      track("add_to_cart", { value: ((variant.pricePaise ?? 0) * qty) / 100, items: [item()] });
    },
    buyNow: () => {
      if (blocker || !variant) return;
      add(variant.id, qty, { open: false });
      track("add_to_cart", { value: ((variant.pricePaise ?? 0) * qty) / 100, items: [item()] });
      router.push("/checkout");
    },
  };
}
