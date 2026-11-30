"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { cart, pendingOrder, useCart } from "@/lib/cart-store";
import { useQuote } from "@/lib/use-quote";
import { CartLines, Totals } from "@/components/OrderSummary";
import { announce } from "@/components/Announcer";
import { formatINR } from "@/lib/money";
import type { LineIssue } from "@/lib/pricing";
import type { ClientCheckout } from "@/lib/payments/types";

type Fulfillment = "PICKUP" | "DELIVERY";
type Form = { name: string; phone: string; email: string; line1: string; line2: string; landmark: string; city: string; pincode: string; notes: string; slot: string };
const EMPTY: Form = { name: "", phone: "", email: "", line1: "", line2: "", landmark: "", city: "", pincode: "", notes: "", slot: "" };
const DRAFT_KEY = "am_checkout_draft";

declare global { interface Window { Razorpay?: new (o: object) => { open(): void; on(e: string, cb: (r: { error?: { description?: string } }) => void): void } } }

function randomKey() {
  const a = new Uint8Array(18); crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.async = true;
    s.onload = () => resolve(); s.onerror = () => reject(new Error("Couldn't load the payment window"));
    document.head.appendChild(s);
  });
}

export function CheckoutClient() {
  const s = useCart();
  const [fulfillment, setFulfillment] = useState<Fulfillment>("DELIVERY");
  const [f, setF] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form | "form", string>>>({});
  const [banner, setBanner] = useState<{ kind: "error" | "warn" | "ok"; title: string; body?: string } | null>(null);
  const [serverIssues, setServerIssues] = useState<LineIssue[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const summaryRef = useRef<HTMLDivElement>(null);
  const lines = cart.toApi(s);
  const { data, loading } = useQuote(lines, fulfillment, f.pincode, refreshKey);
  const quote = data?.quote ?? null;
  const issues = serverIssues.length ? serverIssues : quote?.issues ?? [];
  const deliveryOk = fulfillment === "DELIVERY" && data?.delivery?.ok === true;

  // Restore draft (not payment data — there is none) and read the payment-return status.
  // Browser-only state (sessionStorage, URL) can only be read after hydration, so this runs in an effect.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try { const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null"); if (d) { setF({ ...EMPTY, ...d.f, slot: "" }); setFulfillment(d.fulfillment ?? "DELIVERY"); } } catch {}
    const p = new URLSearchParams(window.location.search).get("payment");
    if (p === "declined") setBanner({ kind: "error", title: "Your payment was declined — nothing was charged.", body: "Your cart is saved. Try another card, RuPay/UPI app, or payment method." });
    if (p === "cancelled") setBanner({ kind: "warn", title: "Payment cancelled.", body: "Your cart and details are saved. You can pay whenever you're ready." });
    if (p) window.history.replaceState(null, "", "/checkout");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ f: { ...f, slot: "" }, fulfillment })); } catch {} }, [f, fulfillment]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- server-reported issues are stale once the cart (external store) changes
  useEffect(() => { setServerIssues([]); }, [s.updatedAt]);
  useEffect(() => { if (banner) document.getElementById("checkout-banner")?.focus(); }, [banner]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const slotsByDay = useMemo(() => {
    const m = new Map<string, { start: string; label: string }[]>();
    for (const sl of data?.slots ?? []) { if (!m.has(sl.dayLabel)) m.set(sl.dayLabel, []); m.get(sl.dayLabel)!.push(sl); }
    return [...m.entries()];
  }, [data?.slots]);

  function validate(): boolean {
    const e: typeof errors = {};
    if (f.name.trim().length < 2) e.name = "Enter your name.";
    if (!/^(\+?91|0)?[6-9]\d{9}$/.test(f.phone.replace(/[\s-]/g, ""))) e.phone = "Enter a 10-digit Indian mobile number.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = "Enter a valid email address for your receipt.";
    if (fulfillment === "DELIVERY") {
      if (f.line1.trim().length < 5) e.line1 = "Enter your house/flat number and street.";
      if (f.city.trim().length < 2) e.city = "Enter your city or town.";
      if (!/^[1-9]\d{5}$/.test(f.pincode)) e.pincode = "Enter a valid 6-digit PIN code.";
      else if (data?.delivery && !data.delivery.ok) e.pincode = data.delivery.error;
    } else if (!f.slot) e.slot = "Choose a pickup time.";
    setErrors(e);
    if (Object.keys(e).length) {
      setBanner({ kind: "error", title: `Please fix ${Object.keys(e).length} ${Object.keys(e).length === 1 ? "field" : "fields"} below.` });
      return false;
    }
    return true;
  }

  function idempotencyKey(payload: string) {
    try {
      const saved = JSON.parse(sessionStorage.getItem("am_idem") ?? "null");
      if (saved?.payload === payload) return saved.key as string;
      const key = randomKey();
      sessionStorage.setItem("am_idem", JSON.stringify({ payload, key }));
      return key;
    } catch { return randomKey(); }
  }

  async function pay(e: React.FormEvent, retried = false) {
    e.preventDefault();
    if (submitting || !quote) return;
    setBanner(null);
    if (issues.length) { setBanner({ kind: "error", title: "Some items in your cart are unavailable.", body: "Remove them to continue — the rest of your order is kept." }); return; }
    if (!validate()) return;
    const body = {
      lines, fulfillment,
      customer: { name: f.name.trim(), phone: f.phone, email: f.email.trim() },
      address: fulfillment === "DELIVERY" ? { line1: f.line1.trim(), line2: f.line2.trim() || undefined, landmark: f.landmark.trim() || undefined, city: f.city.trim(), pincode: f.pincode } : undefined,
      pickupSlot: fulfillment === "PICKUP" ? f.slot : undefined,
      notes: f.notes.trim() || undefined,
      expectedTotalPaise: quote.totalPaise,
    };
    const payloadStr = JSON.stringify(body);
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, idempotencyKey: idempotencyKey(payloadStr) }) });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.alreadyPaid) { window.location.assign(`/track#${json.trackingToken}`); return; }
      if (res.ok) { await startPayment(json.checkout, json.trackingToken, json.orderRef); return; }
      if (json.code === "KEY_REUSED" && !retried) { sessionStorage.removeItem("am_idem"); setSubmitting(false); return pay(e, true); }
      if (json.code === "ITEMS_UNAVAILABLE") {
        setServerIssues(json.issues ?? []);
        setBanner({ kind: "error", title: json.message, body: "We haven't charged you. Remove or adjust the highlighted items and try again." });
        announce("Some items are no longer available. They are highlighted in your order summary.");
        summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (json.code === "TOTAL_CHANGED") {
        setRefreshKey((k) => k + 1);
        setBanner({ kind: "warn", title: json.message, body: `New total: ${formatINR(json.totalPaise)}. Please review and pay again.` });
      } else if (json.field) {
        setErrors((x) => ({ ...x, [json.field === "pickupSlot" ? "slot" : json.field]: json.message ?? json.error }));
        setBanner({ kind: "error", title: json.message ?? json.error });
        setRefreshKey((k) => k + 1);
      } else {
        setBanner({ kind: "error", title: json.message ?? json.error ?? "Something went wrong. Nothing was charged — please try again." });
      }
    } catch {
      setBanner({ kind: "error", title: "We couldn't reach our server. Check your connection — nothing was charged." });
    }
    setSubmitting(false);
  }

  async function startPayment(checkout: ClientCheckout, token: string, ref: string) {
    pendingOrder.set({ ref, token });
    if (checkout.provider === "mock") { window.location.assign(checkout.checkoutUrl); return; }
    try { await loadRazorpay(); } catch {
      setSubmitting(false);
      setBanner({ kind: "error", title: "The secure payment window couldn't load.", body: "Check your connection and try again. Nothing was charged." });
      return;
    }
    const rzp = new window.Razorpay!({
      key: checkout.keyId, order_id: checkout.providerOrderId, amount: checkout.amountPaise, currency: checkout.currency,
      name: checkout.name, description: checkout.description, prefill: checkout.prefill, theme: { color: "#9c2a1a" },
      handler: async (r: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        setBanner({ kind: "ok", title: "Payment received — confirming your order…" });
        try {
          await fetch("/api/checkout/verify", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, providerOrderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }) });
        } catch { /* webhook + sweep will still confirm it */ }
        window.location.assign(`/track#${token}`);
      },
      modal: {
        ondismiss: () => { setSubmitting(false); setBanner({ kind: "warn", title: "Payment window closed.", body: "If you completed payment, check your order status — otherwise nothing was charged and your cart is saved." }); },
        confirm_close: true,
      },
    });
    rzp.on("payment.failed", (r) => {
      setBanner({ kind: "error", title: "Your payment was declined — nothing was charged.", body: `${r.error?.description ?? ""} You can retry in the payment window or choose another method.`.trim() });
    });
    rzp.open();
  }

  if (!s.lines.length) {
    return (
      <div className="container" style={{ padding: "24px 18px 60px", maxWidth: 760 }}>
        <h1>Checkout</h1>
        {banner && <div id="checkout-banner" tabIndex={-1} className={`alert alert-${banner.kind}`} role="alert"><h2>{banner.title}</h2>{banner.body && <p style={{ margin: 0 }}>{banner.body}</p>}</div>}
        <div className="panel"><p>Your cart is empty.</p><Link href="/menu" className="btn btn-primary">Browse the menu</Link></div>
      </div>
    );
  }

  const err = (k: keyof Form) => errors[k] ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` } : {};
  const errorText = (k: keyof Form) => errors[k] ? <span id={`${k}-error`} className="field-error">{errors[k]}</span> : null;

  return (
    <div className="container">
      <h1 style={{ marginTop: 24 }}>Checkout</h1>
      <p className="muted">Guest checkout — no account needed. All prices are confirmed by our server before you pay.</p>
      {banner && (
        <div id="checkout-banner" tabIndex={-1} className={`alert alert-${banner.kind}`} role="alert">
          <h2>{banner.title}</h2>{banner.body && <p style={{ margin: 0 }}>{banner.body}</p>}
          {banner.kind === "warn" && banner.title.startsWith("Payment window") && pendingOrder.get() && <p style={{ margin: "6px 0 0" }}><Link href={`/track#${pendingOrder.get()!.token}`}>Check order status</Link></p>}
        </div>
      )}
      {data && !data.store.orderingOpen && <div className="alert alert-warn" role="status"><strong>{data.store.headline}.</strong> {data.store.reason}</div>}

      <form className="checkout-grid" onSubmit={pay} noValidate>
        <div>
          <section className="panel" aria-labelledby="h-method">
            <h2 id="h-method"><span className="step-num" aria-hidden="true">1</span>Pickup or delivery</h2>
            <fieldset>
              <legend className="sr-only">How would you like to get your order?</legend>
              <div className="toggle-cards">
                <label className="choice"><input type="radio" name="fulfillment" checked={fulfillment === "DELIVERY"} onChange={() => setFulfillment("DELIVERY")} /><span className="choice-label">Delivery<small>Anywhere in India</small></span></label>
                <label className="choice"><input type="radio" name="fulfillment" checked={fulfillment === "PICKUP"} onChange={() => setFulfillment("PICKUP")} /><span className="choice-label">Pickup<small>Chennai kitchen</small></span></label>
              </div>
            </fieldset>

            {fulfillment === "DELIVERY" ? (
              <div>
                <div className="field"><label htmlFor="line1">House / flat, street *</label><input id="line1" className="input" autoComplete="address-line1" value={f.line1} onChange={set("line1")} {...err("line1")} />{errorText("line1")}</div>
                <div className="field"><label htmlFor="line2">Area / locality</label><input id="line2" className="input" autoComplete="address-line2" value={f.line2} onChange={set("line2")} /></div>
                <div className="field"><label htmlFor="landmark">Landmark</label><input id="landmark" className="input" value={f.landmark} onChange={set("landmark")} /></div>
                <div className="row-2">
                  <div className="field"><label htmlFor="city">City / town *</label><input id="city" className="input" autoComplete="address-level2" value={f.city} onChange={set("city")} {...err("city")} />{errorText("city")}</div>
                  <div className="field"><label htmlFor="pincode">PIN code *</label><input id="pincode" className="input" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={f.pincode} onChange={(e) => { setF((x) => ({ ...x, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })); setErrors((x) => ({ ...x, pincode: undefined })); }} {...err("pincode")} aria-describedby={errors.pincode ? "pincode-error" : "pincode-status"} />{errorText("pincode")}</div>
                </div>
                <div id="pincode-status" aria-live="polite">
                  {f.pincode.length === 6 && data?.delivery && (data.delivery.ok
                    ? <p className="alert alert-ok" style={{ marginBottom: 0 }}><strong>We deliver to {data.delivery.region}</strong> ({data.delivery.zone}). {data.delivery.feePaise ? `Delivery fee ${formatINR(data.delivery.feePaise)}.` : "Free delivery."}<br />{data.delivery.promisedLabel}.</p>
                    : <p className="alert alert-error" style={{ marginBottom: 0 }}>{data.delivery.error}</p>)}
                </div>
              </div>
            ) : (
              <div>
                {data?.pickup && (
                  <div className="alert alert-warn" style={{ background: "var(--bg)", color: "var(--ink)", border: "1px solid var(--line)" }}>
                    <strong>Pickup location</strong>
                    <address style={{ fontStyle: "normal" }}>{data.pickup.addressLines.map((l) => <div key={l}>{l}</div>)}</address>
                    <span className="small muted">{data.pickup.instructions}</span>
                  </div>
                )}
                <fieldset aria-describedby={errors.slot ? "slot-error" : undefined}>
                  <legend>Collection time *</legend>
                  {!slotsByDay.length && <p className="muted">{loading ? "Loading times…" : "No pickup times are available in the next few days. Please choose delivery."}</p>}
                  {slotsByDay.map(([day, slots]) => (
                    <div key={day} className="slot-day">
                      <h3>{day}</h3>
                      <div className="slots">
                        {slots.map((sl) => (
                          <label key={sl.start} className="slot"><input type="radio" name="slot" value={sl.start} checked={f.slot === sl.start} onChange={set("slot")} /><span>{sl.label}</span></label>
                        ))}
                      </div>
                    </div>
                  ))}
                  {errorText("slot")}
                </fieldset>
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="h-contact">
            <h2 id="h-contact"><span className="step-num" aria-hidden="true">2</span>Your details</h2>
            <div className="field"><label htmlFor="name">Full name *</label><input id="name" className="input" autoComplete="name" value={f.name} onChange={set("name")} {...err("name")} />{errorText("name")}</div>
            <div className="row-2">
              <div className="field"><label htmlFor="phone">Mobile number *</label><input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" value={f.phone} onChange={set("phone")} {...err("phone")} />{errorText("phone")}</div>
              <div className="field"><label htmlFor="email">Email for receipt *</label><input id="email" className="input" type="email" autoComplete="email" value={f.email} onChange={set("email")} {...err("email")} />{errorText("email")}</div>
            </div>
            <div className="field"><label htmlFor="notes">Order notes</label><textarea id="notes" className="input" maxLength={500} value={f.notes} onChange={set("notes")} aria-describedby="notes-hint" /><span id="notes-hint" className="hint">E.g. less spicy, gate code, gift message. Max 500 characters.</span></div>
          </section>
        </div>

        <div className="summary-col" ref={summaryRef}>
          <section className="panel" aria-labelledby="h-summary">
            <h2 id="h-summary"><span className="step-num" aria-hidden="true">3</span>Review &amp; pay</h2>
            <CartLines lines={s.lines} quote={quote} issues={issues} editable />
            {quote ? <Totals quote={quote} fulfillment={fulfillment} deliveryKnown={deliveryOk} /> : <p className="muted" role="status">Calculating your total…</p>}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting || !quote || loading || (data ? !data.store.orderingOpen : false)}>
              {submitting ? <><span className="spinner" aria-hidden="true" /> Opening secure payment…</> : quote ? `Pay ${formatINR(quote.totalPaise, { decimals: quote.totalPaise % 100 !== 0 })} securely` : "Pay securely"}
            </button>
            <ul className="pay-methods" aria-label="Accepted payment methods"><li>RuPay</li><li>UPI</li><li>Visa</li><li>Mastercard</li><li>Netbanking</li></ul>
            <p className="small muted" style={{ marginTop: 10 }}>Payments are processed by Razorpay. Your card details go directly to them — we never see or store them. By paying you agree to our <Link href="/policies">shipping &amp; refund policy</Link>.</p>
          </section>
        </div>
      </form>
    </div>
  );
}
