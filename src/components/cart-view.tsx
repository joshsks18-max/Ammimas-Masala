"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { formatINR } from "@/lib/money";
import { cart, useCart } from "./cart-store";
import { announce } from "./announcer";
import { PROBLEM_TEXT, useQuote } from "./use-quote";

export function CartView() {
  const lines = useCart();
  const { data, error, loading } = useQuote(lines);
  const announced = useRef("");

  const problems = useMemo(() => data?.quote.lines.filter((l) => l.problem) ?? [], [data]);
  useEffect(() => {
    const sig = problems.map((p) => p.variantId + p.problem).join(",");
    if (sig && sig !== announced.current) {
      announce(`${problems.length} item${problems.length > 1 ? "s" : ""} in your bag need attention: ${problems.map((p) => `${p.productName} ${p.variantLabel}: ${PROBLEM_TEXT[p.problem!]}`).join(" ")}`);
    }
    announced.current = sig;
  }, [problems]);

  if (!lines.length)
    return (
      <div className="rounded-3xl border border-line bg-paper p-8 text-center">
        <p className="text-lg">Your bag is empty.</p>
        <Link href="/shop" className="btn btn-primary mt-4">Browse the shop</Link>
      </div>
    );

  const priced = (i: number) => data?.quote.lines[i];
  const setQty = (key: string, q: number, name: string) => {
    cart.setQty(key, q);
    announce(q <= 0 ? `Removed ${name} from your cart.` : `${name} quantity updated to ${q}.`);
  };

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_320px]">
      <ul className="divide-y divide-line rounded-3xl border border-line bg-paper" aria-label="Items in your bag" data-testid="cart-lines">
        {lines.map((l, i) => {
          const p = priced(i);
          return (
            <li key={l.key} className={`flex gap-3 p-4 ${p?.problem ? "bg-chilli/5" : ""}`} data-testid="cart-line" data-problem={p?.problem ?? ""}>
              <Image src={l.image} alt="" width={88} height={66} className="h-[66px] w-[88px] shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <Link href={`/products/${l.slug}`} className="font-semibold hover:underline">{l.name}</Link>
                <p className="text-sm text-muted">{[l.variantLabel, ...l.optionLabels].join(" · ")}</p>
                {p?.problem && <p className="mt-1 text-sm font-semibold text-chilli" data-testid="line-problem">{PROBLEM_TEXT[p.problem]}{p.problem === "INSUFFICIENT_STOCK" && p.available !== null ? ` Only ${p.available} left.` : ""}</p>}
                <div className="mt-2 flex items-center gap-3">
                  <div className="flex items-center rounded-full border border-line">
                    <button type="button" className="h-11 w-11 text-lg font-bold" onClick={() => setQty(l.key, l.quantity - 1, l.name)} aria-label={`Decrease quantity of ${l.name}`}>−</button>
                    <span className="w-8 text-center font-semibold" aria-label={`Quantity ${l.quantity}`}>{l.quantity}</span>
                    <button type="button" className="h-11 w-11 text-lg font-bold disabled:opacity-40" disabled={l.quantity >= 20} onClick={() => setQty(l.key, l.quantity + 1, l.name)} aria-label={`Increase quantity of ${l.name}`}>+</button>
                  </div>
                  <button type="button" className="min-h-11 text-sm font-medium text-chilli underline" onClick={() => setQty(l.key, 0, l.name)}>Remove<span className="sr-only"> {l.name}</span></button>
                </div>
              </div>
              <p className="shrink-0 font-semibold">{p ? formatINR(p.lineTotalPaise) : formatINR(l.unitPricePaise * l.quantity)}</p>
            </li>
          );
        })}
      </ul>
      <aside aria-labelledby="sum" className="h-fit rounded-3xl border border-line bg-paper p-5 md:sticky md:top-24">
        <h2 id="sum" className="text-xl font-semibold">Summary</h2>
        {problems.length > 0 && (
          <div className="mt-3 rounded-xl bg-chilli/10 p-3 text-sm" role="alert">
            <p className="font-semibold text-chilli">{problems.length} item{problems.length > 1 ? "s" : ""} can&rsquo;t be ordered right now.</p>
            <button type="button" className="mt-2 font-semibold underline" data-testid="remove-problem-items" onClick={() => { cart.removeMany(problems.map((p) => lines[p.index]?.key).filter(Boolean)); announce("Removed unavailable items. The rest of your order is kept."); }}>
              Remove them and keep the rest
            </button>
          </div>
        )}
        <dl className="mt-3 space-y-1">
          <div className="flex justify-between"><dt>Items</dt><dd data-testid="cart-subtotal">{data ? formatINR(data.quote.subtotalPaise) : "…"}</dd></div>
          <div className="flex justify-between text-sm text-muted"><dt>Delivery</dt><dd>Calculated at checkout</dd></div>
          {data && <div className="flex justify-between text-sm text-muted"><dt>Includes GST</dt><dd>{formatINR(data.quote.taxIncludedPaise)}</dd></div>}
        </dl>
        {error && <p className="error-text" role="alert">{error}</p>}
        {data && !data.store.canOrder && <p className="mt-3 text-sm text-chilli">{data.store.reason}</p>}
        <Link
          href="/checkout"
          aria-disabled={!data || problems.length > 0 || loading || !data.store.canOrder}
          className={`btn btn-primary mt-4 w-full ${!data || problems.length > 0 || loading || !data?.store.canOrder ? "pointer-events-none opacity-50" : ""}`}
          data-testid="go-checkout"
        >
          Checkout as guest
        </Link>
        <p className="mt-2 text-center text-xs text-muted">No account needed.</p>
      </aside>
    </div>
  );
}
