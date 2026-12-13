"use client";
import Link from "next/link";
import { formatINR } from "@/lib/money";
import { useWishlist, wishlist } from "./wishlist-store";

export function WishlistView({ products }: { products: { slug: string; name: string; variants: { label: string; pricePaise: number }[] }[] }) {
  const slugs = useWishlist();
  const items = products.filter((p) => slugs.includes(p.slug));
  if (!items.length)
    return (
      <p className="mt-6 text-muted">
        Nothing saved yet. Tap <strong className="text-ink">Save for later</strong> on any product to keep it here. <Link href="/shop" className="font-semibold text-leaf underline">Browse the shop</Link>
      </p>
    );
  return (
    <ul className="mt-6">
      {items.map((p) => (
        <li key={p.slug} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4">
          <div>
            <Link href={`/products/${p.slug}`} className="font-display text-[1.5rem] font-semibold hover:text-leaf hover:underline">{p.name}</Link>
            <p className="tabular text-sm text-muted">{p.variants.map((v) => `${v.label} ${formatINR(v.pricePaise)}`).join(", ")}</p>
          </div>
          <div className="flex gap-2">
            <Link href={`/products/${p.slug}`} className="btn btn-primary">Choose size</Link>
            <button type="button" onClick={() => wishlist.remove(p.slug)} className="btn btn-secondary">Remove</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
