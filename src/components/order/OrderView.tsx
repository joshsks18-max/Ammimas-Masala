"use client";

import { useState } from "react";
import type { PublicOrder } from "@/lib/orders";
import { formatGrams, formatINR, STATUS_LABEL } from "@/lib/pricing";

type Live = { status: string | null; edd: string | null; url: string | null; activities: { date: string; activity: string; location: string }[] } | null;

const FLOW = ["placed", "confirmed", "packed", "shipped", "delivered"];

export function OrderView({ order, live, fresh }: { order: PublicOrder; live: Live; fresh?: boolean }) {
  const cancelled = order.status === "cancelled";
  const step = FLOW.indexOf(order.status);
  const free = order.items.reduce((s, i) => s + i.freeGrams, 0);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="grid content-start gap-8">
        {fresh && (
          <div className="rounded-3xl bg-plum p-8 text-white">
            <p className="font-display text-4xl">Thank you, {order.name.split(" ")[0]}.</p>
            <p className="mt-3 text-lavender-soft">
              {order.paymentMethod === "cod"
                ? "Your order is placed. Please keep the amount ready in cash when it arrives."
                : order.paymentStatus === "paid"
                  ? "We've received your payment and your order is placed."
                  : "Your order is waiting for payment confirmation."}{" "}
              Save your order ID to track it.
            </p>
          </div>
        )}
        <section className="rounded-3xl bg-white p-6 sm:p-8" aria-labelledby="status-h">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="status-h" className="text-3xl">
              Order {order.id}
            </h2>
            <p className="text-sm text-ink-soft">Placed {new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>
          </div>
          {cancelled ? (
            <p className="mt-6 font-semibold text-chilli">This order was cancelled.</p>
          ) : order.status === "awaiting_payment" ? (
            <p className="mt-6 text-ink-soft">Waiting for payment. If you&rsquo;ve paid and this doesn&rsquo;t update within a few minutes, contact us with your order ID.</p>
          ) : (
            <ol className="mt-8 grid grid-cols-5 gap-2" aria-label="Order progress">
              {FLOW.map((s, i) => (
                <li key={s} className="grid gap-2 text-center text-xs font-semibold sm:text-sm" aria-current={i === step ? "step" : undefined}>
                  <span className={`h-1.5 rounded-full ${i <= step ? "bg-plum" : "bg-lavender-soft"}`} />
                  <span className={i <= step ? "text-ink" : "text-ink-soft"}>{STATUS_LABEL[s]}</span>
                </li>
              ))}
            </ol>
          )}
          {(order.awb || order.trackingUrl) && (
            <div className="mt-8 rounded-2xl bg-mist p-5 text-sm">
              <p>
                <span className="font-semibold">Shipped via {order.courier || "courier"}</span>
                {order.awb && <> · AWB {order.awb}</>}
              </p>
              {live?.status && <p className="mt-1">Courier status: {live.status}{live.edd ? `, expected ${live.edd}` : ""}</p>}
              {(live?.url || order.trackingUrl) && (
                <a href={live?.url || order.trackingUrl!} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-plum underline">
                  Open courier tracking
                </a>
              )}
              {live?.activities?.length ? (
                <ul className="mt-4 grid gap-2 border-l-2 border-lavender pl-4">
                  {live.activities.map((a, i) => (
                    <li key={i}>
                      <span className="font-semibold">{a.activity}</span> <span className="text-ink-soft">{a.location} · {a.date}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </section>
        <section className="rounded-3xl bg-white p-6 sm:p-8" aria-labelledby="ship-h">
          <h2 id="ship-h" className="text-2xl">
            Delivering to
          </h2>
          <address className="mt-3 not-italic leading-relaxed text-ink-soft">
            {order.name}
            <br />
            {order.address.line1}, {order.address.line2}
            {order.address.landmark && <>, near {order.address.landmark}</>}
            <br />
            {order.address.city}, {order.address.state} {order.address.pincode}
          </address>
        </section>
      </div>
      <aside className="grid content-start gap-4 rounded-3xl bg-lavender-soft p-6 sm:p-8">
        <h2 className="text-2xl">Items</h2>
        <ul className="grid gap-3 text-sm">
          {order.items.map((i) => (
            <li key={i.variantId}>
              <div className="flex justify-between gap-3">
                <span>
                  {i.name} <span className="text-ink-soft">({i.size} × {i.qty})</span>
                </span>
                <span className="tabular-nums">{formatINR(i.linePaise)}</span>
              </div>
              {i.freeGrams > 0 && (
                <div className="mt-1 flex justify-between gap-3 text-coriander">
                  <span>Free: {formatGrams(i.freeGrams)} {i.name}</span>
                  <span>₹0</span>
                </div>
              )}
            </li>
          ))}
        </ul>
        <dl className="grid gap-1.5 border-t border-mauve/40 pt-4 text-sm tabular-nums">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(order.subtotalPaise)}</dd></div>
          {free > 0 && <div className="flex justify-between"><dt>Free with 1kg packs ({formatGrams(free)})</dt><dd>₹0</dd></div>}
          {order.discountPaise > 0 && <div className="flex justify-between text-coriander"><dt>Discount ({order.couponCode})</dt><dd>−{formatINR(order.discountPaise)}</dd></div>}
          <div className="flex justify-between"><dt>Shipping</dt><dd>{formatINR(order.shippingPaise)}</dd></div>
          <div className="mt-2 flex justify-between text-base font-bold"><dt>Total</dt><dd>{formatINR(order.totalPaise)}</dd></div>
          <div className="flex justify-between text-ink-soft"><dt>Payment</dt><dd>{order.paymentMethod === "cod" ? "Cash on Delivery" : order.paymentStatus === "paid" ? "Paid online" : "Pending"}</dd></div>
        </dl>
      </aside>
    </div>
  );
}

export function TrackForm({ defaultId = "", onFound }: { defaultId?: string; onFound: (d: { order: PublicOrder; live: Live }, phone: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="grid max-w-xl gap-5 rounded-3xl bg-white p-6 sm:grid-cols-2 sm:p-8"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const orderId = String(fd.get("orderId")).trim().toUpperCase();
        const phone = String(fd.get("phone")).replace(/\D/g, "").slice(-10);
        setBusy(true);
        setError("");
        const res = await fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, phone }) });
        const data = await res.json().catch(() => ({}));
        setBusy(false);
        if (res.ok) onFound(data, phone);
        else setError(data.error ?? "Couldn't find that order.");
      }}
    >
      <div className="field">
        <label htmlFor="t-order">Order ID</label>
        <input id="t-order" name="orderId" defaultValue={defaultId} className="input uppercase" required placeholder="AM241201-XXXXX" />
      </div>
      <div className="field">
        <label htmlFor="t-phone">Mobile number used at checkout</label>
        <input id="t-phone" name="phone" className="input" inputMode="tel" maxLength={10} required />
      </div>
      {error && (
        <p className="text-sm font-medium text-chilli sm:col-span-2" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary sm:col-span-2 sm:justify-self-start" disabled={busy}>
        {busy ? "Looking up…" : "Track order"}
      </button>
    </form>
  );
}
