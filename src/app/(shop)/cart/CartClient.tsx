"use client";
import Link from "next/link";
import { cart, useCart } from "@/lib/cart-store";
import { useQuote } from "@/lib/use-quote";
import { CartLines, Totals } from "@/components/OrderSummary";

export function CartClient() {
  const s = useCart();
  const lines = cart.toApi(s);
  const { data, loading, error } = useQuote(lines, "DELIVERY");
  const issues = data?.quote.issues ?? [];
  const hydrated = s.updatedAt !== 0 || s.lines.length > 0;

  return (
    <div className="container" style={{ padding: "24px 18px 48px", maxWidth: 760 }}>
      <h1>Your cart</h1>
      {!s.lines.length ? (
        <div className="panel">
          <p>{hydrated ? "Your cart is empty." : "Loading your cart…"}</p>
          <Link href="/menu" className="btn btn-primary">Browse the menu</Link>
        </div>
      ) : (
        <div className="panel">
          {issues.length > 0 && (
            <div className="alert alert-error" role="alert">
              <h2>Some items need your attention</h2>
              <p style={{ margin: 0 }}>They sold out or changed while in your cart. Remove or adjust them — the rest of your order is kept.</p>
            </div>
          )}
          {error && <div className="alert alert-warn" role="status">{error}</div>}
          <CartLines lines={s.lines} quote={data?.quote ?? null} issues={issues} editable />
          {data && <Totals quote={data.quote} fulfillment="DELIVERY" deliveryKnown={false} />}
          <p className="small muted">Delivery fee (if any) and pickup times are shown at checkout before you pay.</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link href="/checkout" className="btn btn-primary btn-lg" style={{ flex: "1 1 220px" }}
              aria-disabled={issues.length > 0 || loading} onClick={(e) => { if (issues.length) e.preventDefault(); }}>
              {issues.length ? "Fix items to continue" : "Checkout as guest"}
            </Link>
            <Link href="/menu" className="btn btn-secondary btn-lg">Add more</Link>
          </div>
        </div>
      )}
    </div>
  );
}
