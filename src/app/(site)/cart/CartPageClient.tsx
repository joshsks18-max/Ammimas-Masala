"use client";

import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { CartLines, CartTotals, CouponForm } from "@/components/cart/CartContents";

export function CartPageClient() {
  const { lines, ready, quote } = useCart();
  return (
    <div className="wrap pb-24 pt-12 sm:pt-16">
      <h1 className="text-5xl sm:text-6xl">Your cart</h1>
      {!ready ? null : lines.length === 0 ? (
        <div className="mt-10 max-w-lg rounded-3xl bg-lavender-soft p-10">
          <p className="font-display text-3xl">Your cart is empty</p>
          <p className="mt-2 text-ink-soft">Start with a ghee, a masala or a paste. Every 1kg pack comes with 200g extra, free.</p>
          <Link href="/products" className="btn btn-primary mt-6">
            Browse products
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_24rem]">
          <section aria-label="Items in your cart" className="rounded-3xl bg-white p-6 sm:p-8">
            <CartLines />
          </section>
          <aside className="grid content-start gap-6 rounded-3xl bg-lavender-soft p-6 sm:p-8 lg:sticky lg:top-24">
            <h2 className="text-3xl">Order summary</h2>
            <CouponForm />
            <CartTotals />
            <Link href="/checkout" aria-disabled={!quote?.ok} className={`btn btn-primary min-h-12 ${quote?.ok ? "" : "pointer-events-none opacity-50"}`}>
              Proceed to Checkout
            </Link>
            {quote && !quote.ok && <p className="text-sm text-chilli">Fix the highlighted items to continue.</p>}
            <Link href="/products" className="text-center text-sm font-semibold text-plum underline-offset-4 hover:underline">
              Continue Shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
