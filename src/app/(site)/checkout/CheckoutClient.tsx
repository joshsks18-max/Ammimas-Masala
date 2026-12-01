"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { CartTotals, CouponForm } from "@/components/cart/CartContents";
import { formatGrams, formatINR, INDIAN_STATES } from "@/lib/pricing";
import { track } from "@/lib/analytics";
import { SITE } from "@/lib/site";

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: unknown) => void) => void };
  }
}

const KEY_STORE = "am_checkout_key";
const LAST_ORDER = "am_last_order";

function loadRazorpay() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

function newKey() {
  const k = crypto.randomUUID();
  sessionStorage.setItem(KEY_STORE, k);
  return k;
}

type Field = { name: string; label: string; autoComplete?: string; inputMode?: "numeric" | "email" | "tel"; maxLength?: number; optional?: boolean; type?: string; span?: boolean };
const CONTACT: Field[] = [
  { name: "customer.name", label: "Full name", autoComplete: "name", span: true },
  { name: "customer.phone", label: "Mobile number", autoComplete: "tel-national", inputMode: "tel", maxLength: 10 },
  { name: "customer.email", label: "Email address", autoComplete: "email", type: "email" },
];
const ADDRESS: Field[] = [
  { name: "address.line1", label: "House or flat number", autoComplete: "address-line1" },
  { name: "address.line2", label: "Street address", autoComplete: "address-line2" },
  { name: "address.landmark", label: "Landmark (optional)", optional: true, span: true },
  { name: "address.city", label: "City", autoComplete: "address-level2" },
  { name: "address.pincode", label: "PIN code", autoComplete: "postal-code", inputMode: "numeric", maxLength: 6 },
];

export function CheckoutClient({ online, cod, codMaxPaise }: { online: boolean; cod: boolean; codMaxPaise: number | null }) {
  const { lines, quote, coupon, ready, clear } = useCart();
  const router = useRouter();
  const [method, setMethod] = useState<"razorpay" | "cod">(online ? "razorpay" : "cod");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const began = useRef(false);
  const codAllowed = cod && (codMaxPaise == null || (quote?.totalPaise ?? 0) <= codMaxPaise);
  const canPay = (method === "razorpay" && online) || (method === "cod" && codAllowed);

  useEffect(() => {
    if (!sessionStorage.getItem(KEY_STORE)) newKey();
  }, []);

  useEffect(() => {
    if (quote && !began.current) {
      began.current = true;
      track("begin_checkout", {
        value: quote.totalPaise / 100,
        items: quote.lines.map((l) => ({ item_id: String(l.variantId), item_name: l.name, item_variant: l.size, price: (l.unitPaise ?? 0) / 100, quantity: l.qty })),
      });
    }
  }, [quote]);

  const finish = (orderId: string, phone: string) => {
    sessionStorage.setItem(LAST_ORDER, JSON.stringify({ orderId, phone }));
    sessionStorage.removeItem(KEY_STORE);
    if (quote)
      track("purchase", {
        transaction_id: orderId,
        value: quote.totalPaise / 100,
        items: quote.lines.map((l) => ({ item_id: String(l.variantId), item_name: l.name, item_variant: l.size, price: (l.unitPaise ?? 0) / 100, quantity: l.qty })),
      });
    clear();
    router.push(`/order/${orderId}`);
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setFieldErrors({});
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) ?? "").trim();
    const body = {
      idempotencyKey: sessionStorage.getItem(KEY_STORE) ?? newKey(),
      lines,
      couponCode: coupon,
      paymentMethod: method,
      customer: { name: get("customer.name"), phone: get("customer.phone").replace(/\D/g, "").slice(-10), email: get("customer.email") },
      address: {
        line1: get("address.line1"),
        line2: get("address.line2"),
        landmark: get("address.landmark"),
        city: get("address.city"),
        state: get("address.state"),
        pincode: get("address.pincode"),
      },
    };
    setBusy(true);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) {
        setFieldErrors(data.fieldErrors ?? {});
        setError(data.error ?? "We couldn't place your order.");
        setBusy(false);
        const first = Object.keys(data.fieldErrors ?? {})[0];
        if (first) document.getElementById(first)?.focus();
        return;
      }
      if (data.kind === "cod" || (data.kind === "existing" && data.paid)) return finish(data.orderId, body.customer.phone);
      if (data.kind === "existing") {
        newKey();
        setError("That payment attempt didn't go through. Please try again.");
        setBusy(false);
        return;
      }
      // Razorpay
      if (!(await loadRazorpay()) || !window.Razorpay) {
        setError("The payment window couldn't load. Check your connection and try again.");
        setBusy(false);
        return;
      }
      const rzp = new window.Razorpay({
        key: data.keyId,
        order_id: data.razorpayOrderId,
        amount: data.amount,
        currency: "INR",
        name: "Ammima's Masala",
        description: `Order ${data.orderId}`,
        prefill: { name: body.customer.name, email: body.customer.email, contact: body.customer.phone },
        notes: { order_id: data.orderId },
        theme: { color: "#563D67" },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await fetch("/api/payments/razorpay/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) });
          const out = await v.json().catch(() => ({}));
          if (v.ok && out.ok) finish(out.orderId, body.customer.phone);
          else {
            setError(`We received your payment but couldn't confirm it automatically. Please contact us with order ${data.orderId}.`);
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => {
            setError("Payment wasn't completed. Your cart is saved, so you can try again.");
            setBusy(false);
          },
        },
      });
      rzp.on("payment.failed", async () => {
        await fetch("/api/payments/razorpay/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ razorpay_order_id: data.razorpayOrderId, failed: true }) });
        newKey();
      });
      rzp.open();
    } catch {
      setError("Something went wrong placing your order. Please try again.");
      setBusy(false);
    }
  };

  if (!ready) return <div className="wrap min-h-[60vh]" />;
  if (lines.length === 0)
    return (
      <div className="wrap pb-24 pt-16">
        <h1 className="text-5xl">Checkout</h1>
        <p className="mt-4 text-ink-soft">Your cart is empty.</p>
        <Link href="/products" className="btn btn-primary mt-6">
          Browse products
        </Link>
      </div>
    );

  const input = (f: Field) => (
    <div key={f.name} className={`field ${f.span ? "sm:col-span-2" : ""}`}>
      <label htmlFor={f.name}>{f.label}</label>
      <input
        id={f.name}
        name={f.name}
        type={f.type ?? "text"}
        className="input"
        autoComplete={f.autoComplete}
        inputMode={f.inputMode}
        maxLength={f.maxLength}
        required={!f.optional}
        aria-invalid={Boolean(fieldErrors[f.name])}
        aria-describedby={fieldErrors[f.name] ? `${f.name}-err` : undefined}
      />
      {fieldErrors[f.name] && (
        <p id={`${f.name}-err`} className="field-error">
          {fieldErrors[f.name]}
        </p>
      )}
    </div>
  );

  return (
    <div className="wrap pb-24 pt-12 sm:pt-16">
      <h1 className="text-5xl sm:text-6xl">Checkout</h1>
      <p className="mt-3 text-ink-soft">No account needed. After you order, you&rsquo;ll get an order ID to track it here.</p>
      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_24rem]">
        <form id="checkout-form" onSubmit={submit} className="grid content-start gap-8" noValidate>
          <fieldset className="grid gap-5 rounded-3xl bg-white p-6 sm:grid-cols-2 sm:p-8">
            <legend className="sr-only">Contact details</legend>
            <h2 className="text-3xl sm:col-span-2">Contact</h2>
            {CONTACT.map(input)}
          </fieldset>
          <fieldset className="grid gap-5 rounded-3xl bg-white p-6 sm:grid-cols-2 sm:p-8">
            <legend className="sr-only">Delivery address</legend>
            <h2 className="text-3xl sm:col-span-2">Delivery address</h2>
            {ADDRESS.slice(0, 4).map(input)}
            <div className="field">
              <label htmlFor="address.state">State</label>
              <select id="address.state" name="address.state" className="input" required defaultValue="Tamil Nadu" aria-invalid={Boolean(fieldErrors["address.state"])}>
                {INDIAN_STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {fieldErrors["address.state"] && <p className="field-error">{fieldErrors["address.state"]}</p>}
            </div>
            {input(ADDRESS[4])}
          </fieldset>
          <fieldset className="grid gap-3 rounded-3xl bg-white p-6 sm:p-8">
            <legend className="sr-only">Payment</legend>
            <h2 className="text-3xl">Payment</h2>
            {online && (
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] border-mauve/50 p-4 has-[:checked]:border-plum has-[:checked]:bg-lavender-soft/60">
                <input type="radio" name="method" className="mt-1 h-5 w-5 accent-plum" checked={method === "razorpay"} onChange={() => setMethod("razorpay")} />
                <span>
                  <span className="block font-semibold">Pay online</span>
                  <span className="text-sm text-ink-soft">UPI, credit and debit cards, net banking. Secured by Razorpay; we never see or store your card details.</span>
                </span>
              </label>
            )}
            {cod && (
              <label className={`flex items-start gap-3 rounded-2xl border-[1.5px] border-mauve/50 p-4 has-[:checked]:border-plum has-[:checked]:bg-lavender-soft/60 ${codAllowed ? "cursor-pointer" : "opacity-60"}`}>
                <input type="radio" name="method" className="mt-1 h-5 w-5 accent-plum" checked={method === "cod"} onChange={() => setMethod("cod")} disabled={!codAllowed} />
                <span>
                  <span className="block font-semibold">Cash on Delivery</span>
                  <span className="text-sm text-ink-soft">
                    {codAllowed ? "Pay in cash when your order arrives." : `Available for orders up to ${formatINR(codMaxPaise ?? 0)}.`}
                  </span>
                </span>
              </label>
            )}
            {!online && !cod && (
              <div className="rounded-2xl bg-lavender-soft p-5" role="status">
                <p className="font-semibold">Online payment is being set up</p>
                <p className="mt-1 text-sm text-ink-soft">
                  To order today, call or WhatsApp us on <a className="font-semibold text-plum underline" href={SITE.phoneHref}>{SITE.phone}</a> and we&rsquo;ll take your order directly.
                </p>
              </div>
            )}
          </fieldset>
        </form>

        <aside className="grid content-start gap-6 rounded-3xl bg-lavender-soft p-6 sm:p-8 lg:sticky lg:top-24">
          <h2 className="text-3xl">Your order</h2>
          <ul className="grid gap-3 text-sm">
            {quote?.lines.map((l) => (
              <li key={l.variantId} className="flex justify-between gap-3">
                <span>
                  {l.name} <span className="text-ink-soft">({l.size} × {l.qty})</span>
                  {l.freeGrams > 0 && <span className="offer-badge ml-1 mt-1">+{formatGrams(l.freeGrams)} FREE</span>}
                  {l.problem && <span className="block text-chilli">{l.problem}</span>}
                </span>
                <span className="tabular-nums">{formatINR(l.linePaise)}</span>
              </li>
            ))}
          </ul>
          <CouponForm />
          <CartTotals />
          {error && (
            <p className="rounded-xl bg-white p-3 text-sm font-medium text-chilli" role="alert">
              {error}
            </p>
          )}
          <button type="submit" form="checkout-form" className="btn btn-primary min-h-12" disabled={busy || !quote?.ok || !canPay}>
            {busy ? "Placing order…" : method === "cod" ? "Place order" : `Pay ${quote ? formatINR(quote.totalPaise) : ""}`}
          </button>
          <p className="text-xs leading-relaxed text-ink-soft">
            By placing this order you agree to our <Link href="/policies/terms-and-conditions" className="underline">Terms</Link>,{" "}
            <Link href="/policies/shipping-policy" className="underline">Shipping</Link> and{" "}
            <Link href="/policies/return-and-refund-policy" className="underline">Refund</Link> policies.
          </p>
        </aside>
      </div>
    </div>
  );
}
