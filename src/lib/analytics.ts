"use client";

type Item = { item_id: string; item_name: string; item_variant?: string; price?: number; quantity?: number };

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

const META: Record<string, string> = {
  view_item: "ViewContent",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
  purchase: "Purchase",
};

/** Sends GA4 e-commerce events and the matching Meta Pixel events. No-ops until consent loads the tags. */
export function track(event: "view_item" | "add_to_cart" | "begin_checkout" | "purchase", data: { value?: number; items: Item[]; transaction_id?: string }) {
  const payload = { currency: "INR", ...data };
  window.gtag?.("event", event, payload);
  window.fbq?.("track", META[event], {
    currency: "INR",
    value: data.value,
    content_ids: data.items.map((i) => i.item_id),
    content_type: "product",
  });
}
