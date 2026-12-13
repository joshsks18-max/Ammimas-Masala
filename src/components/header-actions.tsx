"use client";
import Link from "next/link";
import { cartCount, useCart } from "./cart-store";
import { useWishlist } from "./wishlist-store";

const icon = "relative inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 font-semibold hover:bg-paper";

export function HeaderActions() {
  const n = cartCount(useCart());
  const saved = useWishlist().length;
  return (
    <div className="flex items-center gap-0.5">
      <Link href="/search" className={icon} aria-label="Search products">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
      </Link>
      <Link href="/wishlist" className={icon} aria-label={`Wishlist, ${saved} saved`} data-testid="wishlist-button">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>
        {saved > 0 && <span aria-hidden="true" className="text-sm">{saved}</span>}
      </Link>
      <Link href="/cart" className={`${icon} border border-line bg-paper px-3.5`} aria-label={`Bag, ${n} ${n === 1 ? "item" : "items"}`} data-testid="cart-button">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /></svg>
        <span aria-hidden="true">{n}</span>
      </Link>
    </div>
  );
}
