"use client";
import { useSyncExternalStore } from "react";

/**
 * Cart persisted in localStorage (survives refresh, works for guests). Holds IDs + display snapshots only;
 * the server re-prices everything at quote/checkout time.
 */
export type CartLine = {
  lineKey: string; productId: number; variantId: number; optionIds: number[]; quantity: number;
  name: string; variantLabel: string; modifierLabels: string[]; unitPricePaise: number; image: string; href: string;
};
type CartState = { lines: CartLine[]; updatedAt: number };

const KEY = "am_cart_v1";
const EMPTY: CartState = { lines: [], updatedAt: 0 };
let state: CartState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CartState;
      if (Array.isArray(parsed.lines)) state = { lines: parsed.lines.filter((l) => l && Number.isInteger(l.quantity) && l.quantity > 0), updatedAt: parsed.updatedAt ?? 0 };
    }
  } catch { /* storage unavailable or corrupted: start empty */ }
  window.addEventListener("storage", (e) => { if (e.key === KEY) { loaded = false; load(); emit(); } });
}
function save(next: CartState) {
  state = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: keep in memory */ }
  emit();
}
function emit() { listeners.forEach((l) => l()); }

export function useCart(): CartState {
  return useSyncExternalStore(
    (cb) => { load(); listeners.add(cb); return () => listeners.delete(cb); },
    () => { load(); return state; },
    () => EMPTY,
  );
}

export const lineKeyOf = (productId: number, variantId: number, optionIds: number[]) =>
  `${productId}:${variantId}:${[...optionIds].sort((a, b) => a - b).join(",")}`;

export const cart = {
  get: () => { load(); return state; },
  add(line: Omit<CartLine, "lineKey">) {
    load();
    const lineKey = lineKeyOf(line.productId, line.variantId, line.optionIds);
    const existing = state.lines.find((l) => l.lineKey === lineKey);
    const lines = existing
      ? state.lines.map((l) => (l.lineKey === lineKey ? { ...l, ...line, lineKey, quantity: Math.min(20, l.quantity + line.quantity) } : l))
      : [...state.lines, { ...line, lineKey }];
    save({ lines, updatedAt: Date.now() });
  },
  setQty(lineKey: string, quantity: number) {
    load();
    const lines = quantity <= 0 ? state.lines.filter((l) => l.lineKey !== lineKey)
      : state.lines.map((l) => (l.lineKey === lineKey ? { ...l, quantity: Math.min(20, quantity) } : l));
    save({ lines, updatedAt: Date.now() });
  },
  remove(lineKey: string) { this.setQty(lineKey, 0); },
  clear() { save({ lines: [], updatedAt: Date.now() }); },
  count: (s: CartState) => s.lines.reduce((n, l) => n + l.quantity, 0),
  toApi: (s: CartState) => s.lines.map(({ productId, variantId, optionIds, quantity }) => ({ productId, variantId, optionIds, quantity })),
};

/** Remembers the order currently being paid for, so the cart can be cleared once payment is confirmed. */
export const pendingOrder = {
  set(v: { ref: string; token: string }) { try { sessionStorage.setItem("am_pending", JSON.stringify(v)); localStorage.setItem("am_last_order", JSON.stringify(v)); } catch {} },
  get(): { ref: string; token: string } | null { try { return JSON.parse(sessionStorage.getItem("am_pending") ?? "null"); } catch { return null; } },
  clear() { try { sessionStorage.removeItem("am_pending"); } catch {} },
  last(): { ref: string; token: string } | null { try { return JSON.parse(localStorage.getItem("am_last_order") ?? "null"); } catch { return null; } },
};
