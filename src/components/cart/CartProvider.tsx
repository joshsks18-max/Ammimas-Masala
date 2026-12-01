"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Quote } from "@/lib/quote";

type Line = { variantId: number; qty: number };
type Stored = { lines: Line[]; coupon: string | null };

type CartCtx = {
  lines: Line[];
  count: number;
  coupon: string | null;
  quote: Quote | null;
  loading: boolean;
  ready: boolean;
  open: boolean;
  setOpen: (v: boolean) => void;
  add: (variantId: number, qty: number, opts?: { open?: boolean }) => void;
  setQty: (variantId: number, qty: number) => void;
  swap: (fromVariantId: number, toVariantId: number) => void;
  remove: (variantId: number) => void;
  clear: () => void;
  applyCoupon: (code: string | null) => void;
};

const Ctx = createContext<CartCtx | null>(null);
const KEY = "am_cart_v1";

function read(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { lines: [], coupon: null };
    const s = JSON.parse(raw) as Stored;
    return {
      lines: Array.isArray(s.lines) ? s.lines.filter((l) => Number.isInteger(l.variantId) && l.qty > 0).slice(0, 30) : [],
      coupon: typeof s.coupon === "string" ? s.coupon : null,
    };
  } catch {
    return { lines: [], coupon: null };
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Stored>({ lines: [], coupon: null });
  const [ready, setReady] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    setState(read());
    setReady(true);
    const onStorage = (e: StorageEvent) => e.key === KEY && setState(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* private mode: cart still works for this visit */
    }
    const id = ++reqId.current;
    if (!state.lines.length) {
      setQuote(null);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lines: state.lines, couponCode: state.coupon }),
        });
        if (res.ok && id === reqId.current) setQuote(await res.json());
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [state, ready]);

  const add = useCallback((variantId: number, qty: number, opts?: { open?: boolean }) => {
    setState((s) => {
      const existing = s.lines.find((l) => l.variantId === variantId);
      const lines = existing
        ? s.lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(50, l.qty + qty) } : l))
        : [...s.lines, { variantId, qty }];
      return { ...s, lines };
    });
    if (opts?.open !== false) setOpen(true);
  }, []);

  const setQty = useCallback((variantId: number, qty: number) => {
    setState((s) => ({
      ...s,
      lines: qty <= 0 ? s.lines.filter((l) => l.variantId !== variantId) : s.lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(50, qty) } : l)),
    }));
  }, []);

  const swap = useCallback((from: number, to: number) => {
    setState((s) => {
      const src = s.lines.find((l) => l.variantId === from);
      if (!src) return s;
      const rest = s.lines.filter((l) => l.variantId !== from);
      const target = rest.find((l) => l.variantId === to);
      const lines = target ? rest.map((l) => (l.variantId === to ? { ...l, qty: l.qty + src.qty } : l)) : [...rest, { variantId: to, qty: src.qty }];
      return { ...s, lines };
    });
  }, []);

  const remove = useCallback((variantId: number) => setQty(variantId, 0), [setQty]);
  const clear = useCallback(() => setState({ lines: [], coupon: null }), []);
  const applyCoupon = useCallback((code: string | null) => setState((s) => ({ ...s, coupon: code?.trim().toUpperCase() || null })), []);

  const value = useMemo<CartCtx>(
    () => ({
      lines: state.lines,
      count: state.lines.reduce((n, l) => n + l.qty, 0),
      coupon: state.coupon,
      quote,
      loading,
      ready,
      open,
      setOpen,
      add,
      setQty,
      swap,
      remove,
      clear,
      applyCoupon,
    }),
    [state, quote, loading, ready, open, add, setQty, swap, remove, clear, applyCoupon],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
