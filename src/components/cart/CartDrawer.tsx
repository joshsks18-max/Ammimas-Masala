"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCart } from "./CartProvider";
import { CartLines, CartTotals } from "./CartContents";

export function CartDrawer() {
  const { open, setOpen, lines, quote } = useCart();
  const panel = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, setOpen]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60]">
          <motion.div
            className="absolute inset-0 bg-ink/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            tabIndex={-1}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-mist text-ink shadow-2xl outline-none"
            initial={reduce ? { opacity: 0 } : { x: "100%" }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={{ type: "tween", duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between border-b border-mauve/30 px-5 py-4">
              <h2 id="cart-title" className="text-2xl">
                Your cart
              </h2>
              <button type="button" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-lavender-soft" aria-label="Close cart">
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M3 3l12 12M15 3L3 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {lines.length === 0 ? (
              <div className="grid flex-1 place-content-center gap-4 px-8 text-center">
                <p className="font-display text-3xl">Nothing in here yet</p>
                <p className="text-ink-soft">Pick a masala, ghee or paste and it will wait for you here.</p>
                <Link href="/products" className="btn btn-primary mx-auto" onClick={() => setOpen(false)}>
                  Browse products
                </Link>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-5 py-5">
                  <CartLines compact />
                </div>
                <div className="grid gap-4 border-t border-mauve/30 bg-lavender-soft/60 px-5 py-5">
                  <CartTotals />
                  <div className="grid grid-cols-2 gap-3">
                    <Link href="/cart" className="btn btn-ghost" onClick={() => setOpen(false)}>
                      View cart
                    </Link>
                    <Link
                      href="/checkout"
                      aria-disabled={!quote?.ok}
                      className={`btn btn-primary ${quote?.ok ? "" : "pointer-events-none opacity-50"}`}
                      onClick={() => setOpen(false)}
                    >
                      Checkout
                    </Link>
                  </div>
                  <button type="button" className="text-sm font-semibold text-plum underline-offset-4 hover:underline" onClick={() => setOpen(false)}>
                    Continue shopping
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
