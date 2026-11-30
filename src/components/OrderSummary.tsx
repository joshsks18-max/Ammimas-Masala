"use client";
import Image from "next/image";
import Link from "next/link";
import { cart, type CartLine } from "@/lib/cart-store";
import { formatINR } from "@/lib/money";
import type { LineIssue, Quote } from "@/lib/pricing";
import { announce } from "./Announcer";

/** Cart lines with server prices; lines with issues (sold out etc.) are flagged and can be removed individually. */
export function CartLines({ lines, quote, issues, editable }: { lines: CartLine[]; quote: Quote | null; issues: LineIssue[]; editable: boolean }) {
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0 }} aria-label="Items in your cart">
      {lines.map((l) => {
        const priced = quote?.lines.find((q) => q.lineKey === l.lineKey);
        const issue = issues.find((i) => i.lineKey === l.lineKey);
        return (
          <li key={l.lineKey} className={`line${issue ? " has-issue" : ""}`}>
            <Image src={l.image} alt="" width={64} height={64} />
            <div>
              <div className="line-title"><Link href={l.href} style={{ color: "inherit" }}>{l.name}</Link></div>
              <div className="line-meta">{l.variantLabel}{l.modifierLabels.length ? ` · ${l.modifierLabels.join(", ")}` : ""}</div>
              {issue && <p className="field-error" style={{ margin: "6px 0 0" }} role="alert">{issue.message}</p>}
              {editable && (
                <div className="line-actions">
                  <div className="qty" role="group" aria-label={`Quantity of ${l.name}`}>
                    <button type="button" aria-label={`Decrease ${l.name}`} onClick={() => { cart.setQty(l.lineKey, l.quantity - 1); announce(l.quantity - 1 ? `${l.name} quantity ${l.quantity - 1}` : `${l.name} removed from cart`); }}>−</button>
                    <output>{l.quantity}</output>
                    <button type="button" aria-label={`Increase ${l.name}`} disabled={l.quantity >= 20 || (issue?.available !== undefined && l.quantity >= issue.available)}
                      onClick={() => { cart.setQty(l.lineKey, l.quantity + 1); announce(`${l.name} quantity ${l.quantity + 1}`); }}>+</button>
                  </div>
                  <button type="button" className="btn btn-ghost" onClick={() => { cart.remove(l.lineKey); announce(`${l.name} removed from cart`); }}>Remove</button>
                  {issue?.code === "INSUFFICIENT_STOCK" && issue.available ? (
                    <button type="button" className="btn btn-ghost" onClick={() => { cart.setQty(l.lineKey, issue.available!); announce(`${l.name} reduced to ${issue.available}`); }}>Reduce to {issue.available}</button>
                  ) : null}
                </div>
              )}
              {!editable && <div className="line-meta">Qty {l.quantity}</div>}
            </div>
            <div className="price" style={{ fontSize: "1rem" }}>{priced ? formatINR(priced.lineTotalPaise) : issue ? "—" : formatINR(l.unitPricePaise * l.quantity)}</div>
          </li>
        );
      })}
    </ul>
  );
}

export function Totals({ quote, fulfillment, deliveryKnown }: { quote: Quote; fulfillment: "PICKUP" | "DELIVERY"; deliveryKnown: boolean }) {
  return (
    <div className="totals" aria-live="polite" aria-atomic="true">
      <div><span>Subtotal</span><span>{formatINR(quote.subtotalPaise)}</span></div>
      {quote.taxMode === "inclusive" && <div className="muted small"><span>Includes {quote.taxLabel}</span><span>{formatINR(quote.taxPaise, { decimals: true })}</span></div>}
      {quote.taxMode === "exclusive" && <div><span>{quote.taxLabel}</span><span>{formatINR(quote.taxPaise, { decimals: true })}</span></div>}
      <div><span>{fulfillment === "DELIVERY" ? "Delivery" : "Pickup"}</span><span>{fulfillment === "PICKUP" ? "Free" : deliveryKnown ? (quote.deliveryFeePaise ? formatINR(quote.deliveryFeePaise) : "Free") : "Enter PIN code"}</span></div>
      <div className="grand"><span>Total</span><span>{formatINR(quote.totalPaise, { decimals: quote.totalPaise % 100 !== 0 })}</span></div>
    </div>
  );
}
