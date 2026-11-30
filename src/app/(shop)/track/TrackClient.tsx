"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { cart, pendingOrder } from "@/lib/cart-store";
import { formatINR } from "@/lib/money";
import { announce } from "@/components/Announcer";
import { FLOW, type OrderStatus, type Fulfillment } from "@/lib/order-status";

type View = {
  ref: string; status: OrderStatus; statusLabel: string; fulfillment: Fulfillment; customerFirstName: string;
  promisedLabel: string | null; estimatedAt: string | null; createdAt: string; paidAt: string | null;
  items: { name: string; variant: string; modifiers: string[]; quantity: number; lineTotalPaise: number }[];
  subtotalPaise: number; taxPaise: number; taxMode: string; deliveryFeePaise: number; totalPaise: number;
  destination: string | null; pickup: { addressLines: string[]; instructions: string } | null;
  events: { id: number; at: string; message: string; status: OrderStatus | null; type: string; by: string }[];
  contact: { phone: string; whatsapp: string; email: string };
};

const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
const ACTIVE: OrderStatus[] = ["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"];

export function TrackClient() {
  const [token, setToken] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const lastStatus = useRef<OrderStatus | null>(null);

  useEffect(() => {
    const h = decodeURIComponent(window.location.hash.slice(1));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state / fetches on mount
    if (h) setToken(h); else setError(null);
  }, []);

  const load = useCallback(async (refresh = false) => {
    if (!token) return;
    if (refresh) setChecking(true);
    try {
      const res = await fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, refresh }) });
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "We couldn't load this order."); setView(null); return; }
      setError(null);
      setView(json);
      if (lastStatus.current && lastStatus.current !== json.status) announce(`Order status updated: ${json.statusLabel}`);
      lastStatus.current = json.status;
      // Payment confirmed for the order this browser was paying for → the cart can be emptied.
      const p = pendingOrder.get();
      if (p?.ref === json.ref && json.status !== "PENDING_PAYMENT" && json.status !== "EXPIRED" && json.status !== "CANCELLED") { cart.clear(); pendingOrder.clear(); }
    } catch { setError("You seem to be offline. We'll keep trying."); }
    finally { setChecking(false); }
  }, [token]);

  // Polls saved status only. The timeline only ever shows events recorded by staff or the payment provider.
  useEffect(() => {
    if (!token) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state / fetches on mount
    load(true);
    const pending = view?.status === "PENDING_PAYMENT";
    const id = setInterval(() => load(pending), pending ? 10_000 : 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, view?.status === "PENDING_PAYMENT"]);

  if (!token) {
    return (
      <div className="container" style={{ padding: "24px 18px 48px", maxWidth: 640 }}>
        <h1>Track your order</h1>
        <p>Open the private tracking link from your confirmation page or receipt email. You can also paste it here:</p>
        <form onSubmit={(e) => { e.preventDefault(); const t = manual.trim().split("#").pop() ?? ""; if (t) { window.location.hash = t; setToken(t); } }}>
          <div className="field"><label htmlFor="tl">Tracking link or code</label><input id="tl" className="input" value={manual} onChange={(e) => setManual(e.target.value)} autoComplete="off" /></div>
          <button className="btn btn-primary" type="submit">Track order</button>
        </form>
        {pendingOrder.last() && <p style={{ marginTop: 16 }}><Link href={`/track#${pendingOrder.last()!.token}`} onClick={() => setToken(pendingOrder.last()!.token)}>Open your most recent order ({pendingOrder.last()!.ref})</Link></p>}
      </div>
    );
  }

  if (error && !view) return <div className="container" style={{ padding: "32px 18px" }}><h1>Track your order</h1><div className="alert alert-error" role="alert">{error}</div><Link href="/menu">Back to the menu</Link></div>;
  if (!view) return <div className="container" style={{ padding: "48px 18px" }}><p role="status"><span className="spinner" aria-hidden="true" /> Loading your order…</p></div>;

  const flow = FLOW[view.fulfillment];
  const stepIdx = flow.indexOf(view.status);
  const pending = view.status === "PENDING_PAYMENT";
  const bad = ["EXPIRED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(view.status);
  const wa = `https://wa.me/${view.contact.whatsapp}?text=${encodeURIComponent(`Hi Ammima's Masala, about my order ${view.ref}: `)}`;

  return (
    <div className="container" style={{ maxWidth: 820, paddingBottom: 48 }}>
      <div className="track-hero">
        <span className="eyebrow">Order {view.ref}</span>
        <h1 style={{ fontSize: "clamp(1.7rem,5vw,2.4rem)" }}>
          {pending ? "Confirming your payment…" : bad ? view.statusLabel : `Thank you, ${view.customerFirstName}!`}
        </h1>
        <p className={`status-pill${pending ? " pending" : bad ? " bad" : ""}`} role="status" aria-live="polite">
          {pending && <span className="spinner" aria-hidden="true" />}{view.statusLabel}
        </p>
      </div>

      {pending && (
        <div className="alert alert-warn" role="status">
          <h2>We&apos;re waiting for confirmation from your bank</h2>
          <p>This usually takes under a minute, but some UPI and card payments take longer. <strong>Please don&apos;t pay again.</strong> If the payment succeeded, your order is sent to the kitchen automatically — even if you close this page.</p>
          <button type="button" className="btn btn-primary" onClick={() => load(true)} disabled={checking}>{checking ? "Checking…" : "Check again"}</button>
        </div>
      )}
      {view.status === "EXPIRED" && (
        <div className="alert alert-error" role="status">
          <p style={{ margin: "0 0 8px" }}>The payment wasn&apos;t completed, so this order wasn&apos;t placed and nothing was charged. Your cart is still saved on this device.</p>
          <Link href="/checkout" className="btn btn-primary">Return to checkout</Link>
        </div>
      )}

      {!pending && !bad && stepIdx >= 0 && (
        <>
          <ol className="progress" aria-hidden="true">{flow.map((s, i) => <li key={s} className={i <= stepIdx ? "done" : ""} />)}</ol>
          <ol className="progress-labels" aria-hidden="true">{flow.map((s) => <li key={s}>{({ PAID: "Received", ACCEPTED: "Accepted", PREPARING: "Preparing", READY_FOR_PICKUP: "Ready", OUT_FOR_DELIVERY: "On the way", COMPLETED: view.fulfillment === "PICKUP" ? "Collected" : "Delivered" } as Record<string, string>)[s]}</li>)}</ol>
        </>
      )}

      <div style={{ display: "grid", gap: 16 }}>
        <section className="panel" aria-labelledby="h-when">
          <h2 id="h-when">{view.fulfillment === "PICKUP" ? "Pickup" : "Delivery"}</h2>
          {view.promisedLabel && <p style={{ margin: "0 0 6px" }}><strong>{view.promisedLabel}</strong></p>}
          {view.estimatedAt && <p style={{ margin: "0 0 6px" }}>Latest estimate from the kitchen: <strong>{fmt(view.estimatedAt)}</strong></p>}
          {view.destination && <p className="muted" style={{ margin: 0 }}>Delivering to {view.destination}</p>}
          {view.pickup && <address style={{ fontStyle: "normal" }} className="muted">{view.pickup.addressLines.map((l) => <div key={l}>{l}</div>)}<div className="small">{view.pickup.instructions}</div></address>}
        </section>

        <section className="panel" aria-labelledby="h-updates">
          <h2 id="h-updates">Updates</h2>
          <ol className="timeline">
            {[...view.events].reverse().map((e) => (
              <li key={e.id}><strong>{e.message}</strong><time dateTime={e.at}>{fmt(e.at)} · {e.by}</time></li>
            ))}
          </ol>
          <p className="small muted" style={{ margin: 0 }}>Updates appear here as soon as our kitchen records them.</p>
        </section>

        <section className="panel" aria-labelledby="h-items">
          <h2 id="h-items">Your order</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {view.items.map((i, k) => (
              <li key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <span>{i.quantity} × {i.name} <span className="muted small">— {i.variant}{i.modifiers.length ? `, ${i.modifiers.join(", ")}` : ""}</span></span>
                <span>{formatINR(i.lineTotalPaise)}</span>
              </li>
            ))}
          </ul>
          <div className="totals">
            <div><span>Subtotal</span><span>{formatINR(view.subtotalPaise)}</span></div>
            {view.taxMode === "inclusive" && <div className="muted small"><span>Includes GST</span><span>{formatINR(view.taxPaise, { decimals: true })}</span></div>}
            {view.taxMode === "exclusive" && <div><span>GST</span><span>{formatINR(view.taxPaise, { decimals: true })}</span></div>}
            <div><span>{view.fulfillment === "DELIVERY" ? "Delivery" : "Pickup"}</span><span>{view.deliveryFeePaise ? formatINR(view.deliveryFeePaise) : "Free"}</span></div>
            <div className="grand"><span>{pending || view.status === "EXPIRED" ? "Total" : "Total paid"}</span><span>{formatINR(view.totalPaise)}</span></div>
          </div>
        </section>

        <ContactPanel token={token} view={view} wa={wa} onSent={() => load()} />
      </div>
      {ACTIVE.includes(view.status) && <p className="small muted" style={{ marginTop: 16 }}>Bookmark this page — it&apos;s your private link. Please don&apos;t share it.</p>}
    </div>
  );
}

function ContactPanel({ token, view, wa, onSent }: { token: string; view: View; wa: string; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("late");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) { setState({ kind: "error", text: "Please tell us a little more (at least 5 characters)." }); return; }
    const res = await fetch("/api/track/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, reason, message }) });
    const j = await res.json().catch(() => ({}));
    if (res.ok) { setState({ kind: "ok", text: "Thanks — our kitchen has been alerted and will contact you shortly." }); setMessage(""); onSent(); }
    else setState({ kind: "error", text: j.error ?? "Couldn't send. Please call or WhatsApp us." });
  }
  return (
    <section className="panel" aria-labelledby="h-help">
      <h2 id="h-help">Order late or not right?</h2>
      <p>We&apos;ll sort it out. Reach us directly or report it here.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <a className="btn btn-secondary" href={`tel:${view.contact.phone.replace(/\s/g, "")}`}>Call {view.contact.phone}</a>
        <a className="btn btn-secondary" href={wa} rel="noopener">WhatsApp</a>
        <button type="button" className="btn btn-ghost" aria-expanded={open} aria-controls="report-form" onClick={() => setOpen((o) => !o)}>Report a problem</button>
      </div>
      {open && (
        <form id="report-form" onSubmit={send} style={{ marginTop: 14 }}>
          <div className="field"><label htmlFor="reason">What&apos;s wrong?</label>
            <select id="reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="late">My order is late</option><option value="incorrect">My order is incorrect</option><option value="missing">An item is missing</option><option value="other">Something else</option>
            </select></div>
          <div className="field"><label htmlFor="msg">Details</label><textarea id="msg" className="input" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={800} /></div>
          <button className="btn btn-primary" type="submit">Send to the kitchen</button>
        </form>
      )}
      {state && <p className={`alert alert-${state.kind}`} role={state.kind === "error" ? "alert" : "status"} style={{ marginTop: 12 }}>{state.text}</p>}
    </section>
  );
}
