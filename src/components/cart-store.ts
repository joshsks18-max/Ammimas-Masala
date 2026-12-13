"use client";
// Cart persisted in localStorage so it survives refreshes and failed/declined payments.
// It stores ids and quantities only; prices shown before checkout are re-validated by the server.
import { useSyncExternalStore } from "react";

export interface CartLine {
  key: string; // variantId + sorted optionIds
  variantId: string;
  optionIds: string[];
  quantity: number;
  name: string;
  variantLabel: string;
  optionLabels: string[];
  image: string;
  slug: string;
  unitPricePaise: number; // display hint only
}

const KEY = "am_cart_v1";
const listeners = new Set<() => void>();
let cache: CartLine[] | null = null;
const EMPTY: CartLine[] = [];

function read(): CartLine[] {
  if (cache) return cache;
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? parsed.filter((l) => l && typeof l.variantId === "string" && l.quantity > 0) : [];
  } catch {
    cache = [];
  }
  return cache!;
}

function write(lines: CartLine[]) {
  cache = lines;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* private mode — cart still works for this page view */
  }
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      cache = null;
      listeners.forEach((l) => l());
    }
  });
}

export const lineKey = (variantId: string, optionIds: string[]) => [variantId, ...[...optionIds].sort()].join("|");

export const cart = {
  get: read,
  add(line: Omit<CartLine, "key">) {
    const key = lineKey(line.variantId, line.optionIds);
    const lines = read();
    const existing = lines.find((l) => l.key === key);
    write(existing ? lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, l.quantity + line.quantity) } : l)) : [...lines, { ...line, key }]);
  },
  setQty(key: string, quantity: number) {
    write(quantity <= 0 ? read().filter((l) => l.key !== key) : read().map((l) => (l.key === key ? { ...l, quantity: Math.min(20, quantity) } : l)));
  },
  remove(key: string) {
    write(read().filter((l) => l.key !== key));
  },
  removeMany(keys: string[]) {
    write(read().filter((l) => !keys.includes(l.key)));
  },
  clear() {
    write([]);
  },
};

export function useCart(): CartLine[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => EMPTY,
  );
}

export const cartCount = (lines: CartLine[]) => lines.reduce((s, l) => s + l.quantity, 0);
