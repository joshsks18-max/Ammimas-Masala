"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatINR } from "@/lib/money";
import { cart, useCart } from "./cart-store";
import { announce } from "./announcer";
import { PROBLEM_TEXT, useQuote } from "./use-quote";

interface Props {
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  pickupAddress: string;
  pickupMapUrl: string | null;
  slots: { value: string; label: string }[];
  canOrder: boolean;
  closedReason: string | null;
}

type Fields = Record<"customerName" | "phone" | "email" | "addressLine1" | "addressLine2" | "landmark" | "city" | "state" | "pincode" | "pickupSlot" | "notes", string>;
const EMPTY: Fields = { customerName: "", phone: "", email: "", addressLine1: "", addressLine2: "", landmark: "", city: "", state: "", pincode: "", pickupSlot: "", notes: "" };
const LABELS: Record<string, string> = { customerName: "Full name", phone: "Mobile number", email: "Email", addressLine1: "House / flat, street", city: "City", state: "State", pincode: "PIN code", pickupSlot: "Collection time", fulfillment: "Delivery or pickup", cart: "Cart" };

function checkoutKeyFor(sig: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem("am_checkout_key") || "null");
    if (saved && saved.sig === sig) return saved.key;
    const key = crypto.randomUUID();
    sessionStorage.setItem("am_checkout_key", JSON.stringify({ sig, key }));
    return key;
  } catch {
    return crypto.randomUUID();
  }
}
function resetCheckoutKey() {
  try {
    sessionStorage.removeItem("am_checkout_key");
  } catch {}
}

export function CheckoutForm(p: Props) {
  const lines = useCart();
  const [method, setMethod] = useState<"DELIVERY" | "PICKUP">(p.deliveryEnabled ? "DELIVERY" : "PICKUP");
  const [f, setF] = useState<Fields>(EMPTY);
  const [pinForQuote, setPinForQuote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  const { data, refresh } = useQuote(lines, method === "DELIVERY" ? { fulfillment: "DELIVERY", pincode: pinForQuote } : { fulfillment: "PICKUP", pickupSlot: f.pickupSlot });
  const problems = data?.quote.lines.filter((l) => l.problem) ?? [];
  const feeKnown = !!data?.fulfillment;
  const fulfillmentErr = data?.fulfillmentError;

  // Server answer for the PIN currently entered (derived, not copied into state).
  const pinServerErr = method === "DELIVERY" && pinForQuote && pinForQuote === f.pincode.trim() && fulfillmentErr?.field === "pincode" ? fulfillmentErr.message : "";
  const stateValue = f.state || data?.stateHint || "";
  const errOf = (k: string) => errors[k] || (k === "pincode" ? pinServerErr : "");

  const feeNote = data?.fulfillment && pinForQuote ? `${pinForQuote}|${data.fulfillment.feePaise}|${data.totalPaise}` : "";
  useEffect(() => {
    if (!feeNote || !data?.fulfillment) return;
    announce(`Delivers to ${pinForQuote}. Delivery fee ${data.fulfillment.feePaise ? formatINR(data.fulfillment.feePaise) : "free"}. Total ${formatINR(data.totalPaise)}.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeNote]);
  useEffect(() => {
    if (pinServerErr) announce(`PIN code: ${pinServerErr}`);
  }, [pinServerErr]);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setF((x) => ({ ...x, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
  };

  const errorList = useMemo(() => Object.entries(errors).filter(([, v]) => v), [errors]);

  function validateLocal(): Record<string, string> {
    const e: Record<string, string> = {};
    if (f.customerName.trim().length < 2) e.customerName = "Please enter your name";
    if (!/^(\+91[ -]?)?[6-9]\d{9}$/.test(f.phone.replace(/[\s-]/g, ""))) e.phone = "Enter a 10-digit Indian mobile number";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Enter a valid email for your receipt";
    if (method === "DELIVERY") {
      if (f.addressLine1.trim().length < 5) e.addressLine1 = "Enter your house / flat and street";
      if (f.city.trim().length < 2) e.city = "Enter your city";
      if (stateValue.trim().length < 2) e.state = "Enter your state";
      if (!/^\d{6}$/.test(f.pincode.trim())) e.pincode = "Enter your 6-digit PIN code";
      else if (pinServerErr) e.pincode = pinServerErr;
    } else if (!f.pickupSlot) e.pickupSlot = "Choose a collection time";
    return e;
  }

  function showErrors(e: Record<string, string>, message = "Please fix the highlighted fields.") {
    setErrors(e);
    setFormError(message);
    announce(`${message} ${Object.entries(e).filter(([, v]) => v).map(([k, v]) => `${LABELS[k] ?? k}: ${v}`).join(". ")}`);
    requestAnimationFrame(() => summaryRef.current?.focus());
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (submitting) return;
    const local = validateLocal();
    if (Object.keys(local).length) return showErrors(local);
    if (problems.length) return showErrors({}, "Some items in your cart need attention before you can pay.");
    if (method === "DELIVERY" && (pinForQuote !== f.pincode.trim() || !feeKnown)) {
      // Fee must be visible before payment: quote it first, then let the customer confirm.
      setPinForQuote(f.pincode.trim());
      return showErrors({}, "Please review the delivery fee for your PIN code, then press Pay again.");
    }
    setSubmitting(true);
    setFormError(null);
    const payload = {
      cart: lines.map((l) => ({ variantId: l.variantId, optionIds: l.optionIds, quantity: l.quantity })),
      fulfillment: method,
      customerName: f.customerName,
      phone: f.phone,
      email: f.email,
      notes: f.notes || undefined,
      ...(method === "DELIVERY"
        ? { addressLine1: f.addressLine1, addressLine2: f.addressLine2 || undefined, landmark: f.landmark || undefined, city: f.city, state: stateValue, pincode: f.pincode.trim() }
        : { pickupSlot: f.pickupSlot }),
    };
    const sig = JSON.stringify(payload);
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const r = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, checkoutKey: checkoutKeyFor(sig) }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) {
          announce("Taking you to secure payment.");
          window.location.assign(j.payUrl);
          return;
        }
        if (j.code === "STALE_CHECKOUT") {
          resetCheckoutKey();
          continue;
        }
        if (j.code === "VALIDATION") return showErrors(j.fieldErrors ?? {}, j.message);
        if (j.code === "FULFILLMENT") return showErrors({ [j.field ?? "fulfillment"]: j.message }, j.message);
        if (j.code === "CART_PROBLEM") {
          resetCheckoutKey();
          refresh();
          return showErrors({}, "An item in your cart just sold out or changed. Review your cart below — you can remove it and keep the rest.");
        }
        return showErrors({}, j.message ?? j.error ?? "Something went wrong. Your cart is saved — please try again.");
      }
    } catch {
      showErrors({}, "Network problem — your cart is saved. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!lines.length)
    return (
      <p className="rounded-3xl border border-line bg-paper p-6">
        Your cart is empty. <Link href="/shop" className="font-semibold underline">Browse the shop</Link>
      </p>
    );

  const fieldProps = (k: keyof Fields, label: string, opts: { type?: string; autoComplete?: string; inputMode?: "numeric" | "tel" | "email" | "text"; required?: boolean; hint?: string } = {}) => (
    <div>
      <label htmlFor={k} className="label">{label}{opts.required === false ? <span className="font-normal text-muted"> (optional)</span> : null}</label>
      <input
        id={k}
        name={k}
        className="field"
        type={opts.type ?? "text"}
        autoComplete={opts.autoComplete}
        inputMode={opts.inputMode}
        value={k === "state" ? stateValue : f[k]}
        onChange={set(k)}
        required={opts.required !== false}
        aria-invalid={!!errOf(k)}
        aria-describedby={[errOf(k) ? `${k}-err` : "", opts.hint ? `${k}-hint` : ""].filter(Boolean).join(" ") || undefined}
        onBlur={k === "pincode" ? () => setPinForQuote(f.pincode.trim()) : undefined}
      />
      {opts.hint && <p id={`${k}-hint`} className="mt-1 text-sm text-muted">{opts.hint}</p>}
      {errOf(k) && <p id={`${k}-err`} className="error-text">{errOf(k)}</p>}
    </div>
  );

  const total = data ? data.totalPaise : null;
  const canPay = p.canOrder && !!data;

  return (
    <form onSubmit={submit} noValidate className="grid gap-8 md:grid-cols-[1fr_340px]">
      <div className="space-y-8">
        {(formError || errorList.length > 0) && (
          <div ref={summaryRef} tabIndex={-1} role="alert" className="rounded-2xl border-2 border-chilli bg-chilli/5 p-4" data-testid="checkout-error">
            <p className="font-semibold text-chilli">{formError ?? "Please fix the highlighted fields."}</p>
            {errorList.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-sm">
                {errorList.map(([k, v]) => <li key={k}><a href={`#${k}`} className="underline">{LABELS[k] ?? k}: {v}</a></li>)}
              </ul>
            )}
          </div>
        )}

        <fieldset>
          <legend className="text-2xl font-semibold">1. How would you like it?</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[
              { v: "DELIVERY" as const, t: "Delivery across India", d: "Couriered to your door. Fee shown before you pay.", on: p.deliveryEnabled },
              { v: "PICKUP" as const, t: "Pickup in Chennai", d: "Collect from Ammima's kitchen. Free.", on: p.pickupEnabled },
            ].map((o) => (
              <label key={o.v} className={`flex min-h-16 cursor-pointer gap-3 rounded-2xl border-2 p-4 has-[:checked]:border-brass-deep has-[:checked]:bg-brass-soft/40 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brass-deep ${o.on ? "border-line" : "cursor-not-allowed border-line opacity-50"}`}>
                <input type="radio" name="fulfillment" value={o.v} checked={method === o.v} disabled={!o.on} onChange={() => { setMethod(o.v); setErrors({}); setFormError(null); }} className="mt-1 h-5 w-5 accent-[#2f4a2c]" />
                <span><span className="block font-semibold">{o.t}{!o.on && " (unavailable)"}</span><span className="text-sm text-muted">{o.d}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-2xl font-semibold">2. Your details</legend>
          {fieldProps("customerName", "Full name", { autoComplete: "name" })}
          <div className="grid gap-4 sm:grid-cols-2">
            {fieldProps("phone", "Mobile number", { type: "tel", autoComplete: "tel-national", inputMode: "tel", hint: "For delivery updates from the courier." })}
            {fieldProps("email", "Email", { type: "email", autoComplete: "email", inputMode: "email", hint: "Your receipt and tracking link go here." })}
          </div>
        </fieldset>

        {method === "DELIVERY" ? (
          <fieldset className="space-y-4">
            <legend className="text-2xl font-semibold">3. Delivery address</legend>
            <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
              <div>
                {fieldProps("pincode", "PIN code", { autoComplete: "postal-code", inputMode: "numeric" })}
                <button type="button" onClick={() => setPinForQuote(f.pincode.trim())} className="mt-2 min-h-11 text-sm font-semibold text-brass-deep underline">Check delivery</button>
              </div>
              <div aria-live="polite" className="self-center text-sm" data-testid="delivery-check">
                {data?.fulfillment && pinForQuote ? (
                  <p className="rounded-xl bg-leaf-soft p-3 text-leaf">✓ We deliver to {pinForQuote} ({data.fulfillment.zoneName}). Delivery: <strong>{data.fulfillment.feePaise ? formatINR(data.fulfillment.feePaise) : "Free"}</strong>. {data.fulfillment.promisedNote}</p>
                ) : null}
              </div>
            </div>
            {fieldProps("addressLine1", "House / flat, street", { autoComplete: "address-line1" })}
            {fieldProps("addressLine2", "Area / locality", { autoComplete: "address-line2", required: false })}
            {fieldProps("landmark", "Landmark", { required: false })}
            <div className="grid gap-4 sm:grid-cols-2">
              {fieldProps("city", "City", { autoComplete: "address-level2" })}
              {fieldProps("state", "State", { autoComplete: "address-level1" })}
            </div>
          </fieldset>
        ) : (
          <fieldset className="space-y-4">
            <legend className="text-2xl font-semibold">3. Pickup</legend>
            <div className="rounded-2xl border border-line bg-paper p-4">
              <p className="font-semibold">Pickup location</p>
              <p className="text-muted">{p.pickupAddress}</p>
              {p.pickupMapUrl && <a href={p.pickupMapUrl} className="text-sm font-semibold underline" rel="noopener">Open in Maps</a>}
            </div>
            <div>
              <label htmlFor="pickupSlot" className="label">Collection time</label>
              <select id="pickupSlot" name="pickupSlot" className="field" value={f.pickupSlot} onChange={set("pickupSlot")} aria-invalid={!!errors.pickupSlot} aria-describedby={errors.pickupSlot ? "pickupSlot-err" : "pickupSlot-hint"}>
                <option value="">Choose a time…</option>
                {p.slots.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <p id="pickupSlot-hint" className="mt-1 text-sm text-muted">Times shown are when the kitchen is open (IST).</p>
              {errors.pickupSlot && <p id="pickupSlot-err" className="error-text">{errors.pickupSlot}</p>}
              {!p.slots.length && <p className="error-text">No collection times are available in the next few days. Please choose delivery.</p>}
            </div>
          </fieldset>
        )}

        <div>
          <label htmlFor="notes" className="label">Order notes <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="notes" name="notes" rows={2} maxLength={300} className="field" value={f.notes} onChange={set("notes")} placeholder="e.g. call before delivery, gift message" />
        </div>
      </div>

      <aside aria-labelledby="ordersum" className="h-fit rounded-3xl border border-line bg-paper p-5 md:sticky md:top-24">
        <h2 id="ordersum" className="text-xl font-semibold">Order summary</h2>
        <ul className="mt-3 divide-y divide-line text-sm" data-testid="summary-lines">
          {(data?.quote.lines ?? []).map((l) => (
            <li key={l.index} className="py-2">
              <div className="flex justify-between gap-2"><span>{l.quantity} × {l.productName}</span><span className="shrink-0">{formatINR(l.lineTotalPaise)}</span></div>
              <p className="text-muted">{[l.variantLabel, ...l.modifiers.map((m) => m.name + (m.priceDeltaPaise ? ` (+${formatINR(m.priceDeltaPaise)})` : ""))].join(" · ")}</p>
              {l.problem && (
                <p className="font-semibold text-chilli" data-testid="summary-problem">{PROBLEM_TEXT[l.problem]}{" "}
                  <button type="button" className="underline" onClick={() => { const key = lines[l.index]?.key; if (key) { cart.remove(key); announce(`Removed ${l.productName}. The rest of your order is kept.`); } }}>Remove</button>
                </p>
              )}
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t border-line pt-3">
          <div className="flex justify-between"><dt>Items</dt><dd>{data ? formatINR(data.quote.subtotalPaise) : "…"}</dd></div>
          {data && data.quote.modifiersPaise > 0 && <div className="flex justify-between text-sm text-muted"><dt>incl. add-ons</dt><dd>{formatINR(data.quote.modifiersPaise)}</dd></div>}
          <div className="flex justify-between"><dt>{method === "PICKUP" ? "Pickup" : "Delivery"}</dt><dd data-testid="delivery-fee">{method === "PICKUP" ? "Free" : feeKnown ? (data!.fulfillment!.feePaise ? formatINR(data!.fulfillment!.feePaise) : "Free") : "Enter PIN code"}</dd></div>
          <div className="flex justify-between border-t border-line pt-2 text-lg font-semibold"><dt>Total</dt><dd data-testid="checkout-total">{total !== null && (feeKnown || method === "PICKUP") ? formatINR(total) : "—"}</dd></div>
          {data && <div className="flex justify-between text-sm text-muted"><dt>Includes GST</dt><dd>{formatINR(data.quote.taxIncludedPaise)}</dd></div>}
        </dl>
        {!p.canOrder && <p className="mt-3 text-sm text-chilli">{p.closedReason}</p>}
        <button type="submit" className="btn btn-primary mt-4 w-full text-lg" disabled={!canPay || submitting} data-testid="place-order">
          {submitting ? "Starting secure payment…" : total !== null && (feeKnown || method === "PICKUP") ? `Pay ${formatINR(total)}` : "Continue to payment"}
        </button>
        <p className="mt-2 text-center text-xs text-muted">Secure checkout by Razorpay · RuPay, UPI, cards & net banking. We never see or store your card details.</p>
      </aside>
    </form>
  );
}
