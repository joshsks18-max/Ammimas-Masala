"use client";
// Wishlist kept on this device (product slugs only). Moves to the customer's account once OTP sign-in exists.
import { useSyncExternalStore } from "react";

const KEY = "am_wishlist_v1";
const listeners = new Set<() => void>();
let cache: string[] | null = null;
const EMPTY: string[] = [];

function read(): string[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.filter((s) => typeof s === "string" && /^[a-z0-9-]{1,80}$/.test(s)).slice(0, 50) : [];
  } catch {
    cache = [];
  }
  return cache!;
}
function write(v: string[]) {
  cache = v;
  try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => { if (e.key === KEY) { cache = null; listeners.forEach((l) => l()); } });

export const wishlist = {
  toggle(slug: string) { const cur = read(); write(cur.includes(slug) ? cur.filter((s) => s !== slug) : [...cur, slug]); },
  remove(slug: string) { write(read().filter((s) => s !== slug)); },
};

export function useWishlist(): string[] {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, read, () => EMPTY);
}
