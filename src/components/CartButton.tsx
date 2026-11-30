"use client";
import Link from "next/link";
import { cart, useCart } from "@/lib/cart-store";

export function CartButton() {
  const s = useCart();
  const n = cart.count(s);
  return (
    <Link href="/cart" className="cart-button">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6h15l-1.5 9h-12z" /><path d="M6 6 5 3H2" /><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /></svg>
      <span className="cart-label">Cart</span>
      <span className="cart-count">{n}</span><span className="sr-only">{n === 1 ? " item" : " items"}</span>
    </Link>
  );
}
