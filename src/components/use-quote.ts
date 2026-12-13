"use client";
import { useEffect, useRef, useState } from "react";
import type { CartQuote } from "@/lib/pricing";
import type { CartLine } from "./cart-store";

export interface QuoteResponse {
  quote: CartQuote;
  fulfillment: { feePaise: number; zoneName: string | null; promisedNote: string } | null;
  fulfillmentError: { field: string; message: string } | null;
  stateHint: string | null;
  totalPaise: number;
  store: { canOrder: boolean; reason: string | null };
}

/** Server-priced quote for the current cart (+ optional fulfilment). Debounced. */
export function useQuote(lines: CartLine[], extra?: { fulfillment?: string; pincode?: string; pickupSlot?: string }) {
  const body = JSON.stringify({ cart: lines.map((l) => ({ variantId: l.variantId, optionIds: l.optionIds, quantity: l.quantity })), ...extra });
  const [res, setRes] = useState<{ key: string; data: QuoteResponse | null; error: string | null } | null>(null);
  const [nonce, setNonce] = useState(0);
  const key = `${nonce}:${body}`;
  const seq = useRef(0);
  useEffect(() => {
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/cart/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't update prices");
        const j = (await r.json()) as QuoteResponse;
        if (my === seq.current) setRes({ key, data: j, error: null });
      } catch (e) {
        if (my === seq.current) setRes((prev) => ({ key, data: prev?.data ?? null, error: e instanceof Error ? e.message : "Couldn't update prices" }));
      }
    }, 250);
    return () => clearTimeout(t);
  }, [body, key]);
  /** Re-fetch (e.g. after the server reports an item just sold out). */
  const refresh = () => setNonce((n) => n + 1);
  return { data: res?.data ?? null, error: res?.error ?? null, loading: res?.key !== key, refresh };
}

export const PROBLEM_TEXT = {
  SOLD_OUT: "Sold out — remove it to continue with the rest of your order.",
  UNAVAILABLE: "No longer available — remove it to continue.",
  INSUFFICIENT_STOCK: "Not enough left for this quantity.",
  INVALID_OPTIONS: "Options changed — please re-add this item.",
} as const;
