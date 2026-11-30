"use client";
import { useEffect, useRef, useState } from "react";
import type { Quote } from "./pricing";
import type { PickupSlot, StoreStatus } from "./fulfillment";

export type QuoteResponse = {
  quote: Quote; store: StoreStatus; slots: PickupSlot[];
  delivery: null | { ok: true; region: string; zone: string; feePaise: number; promisedLabel: string; freeAbovePaise: number | null } | { ok: false; error: string };
  pickup: { addressLines: string[]; instructions: string } | null;
};

type Lines = { productId: number; variantId: number; optionIds: number[]; quantity: number }[];

/** Debounced server quote. All money shown at checkout comes from here, never from client math. */
export function useQuote(lines: Lines, fulfillment: "PICKUP" | "DELIVERY", pincode?: string, refreshKey = 0) {
  const [data, setData] = useState<QuoteResponse | null>(null);
  // "loading" is derived: true until the response for the *current* inputs has arrived,
  // so the Pay button can never be pressed against a stale total.
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const body = JSON.stringify({ lines, fulfillment, pincode: pincode && /^\d{6}$/.test(pincode) ? pincode : undefined });
  const requestKey = `${body}#${refreshKey}`;
  const loading = settledKey !== requestKey;

  useEffect(() => {
    if (!lines.length) return;
    const id = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        const json = await res.json();
        if (id !== seq.current) return;
        if (!res.ok) { setError(json.error ?? "Couldn't update prices."); return; }
        setData(json); setError(null);
      } catch { if (id === seq.current) setError("You seem to be offline. Prices will update when you reconnect."); }
      finally { if (id === seq.current) setSettledKey(requestKey); }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, refreshKey]);

  return lines.length ? { data, loading, error } : { data: null, loading: false, error: null };
}
