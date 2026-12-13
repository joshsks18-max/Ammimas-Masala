"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cart } from "./cart-store";
import { announce } from "./announcer";

/** Pending payment: polls a few times, then offers a manual "Check again". */
export function PendingPayment({ token }: { token: string }) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const tries = useRef(0);

  async function check(manual: boolean) {
    setChecking(true);
    try {
      const r = await fetch(`/api/orders/${token}/refresh`, { method: "POST" });
      const j = await r.json();
      if (j.status && j.status !== "PENDING_PAYMENT") {
        announce("Payment status updated.");
        router.refresh();
      } else if (manual) {
        setNote("Still waiting for your bank to confirm. This can take a few minutes for UPI. We'll email you as soon as it's confirmed — it's safe to close this page.");
        announce("Still waiting for confirmation.");
      }
    } catch {
      if (manual) setNote("We couldn't check just now. Please try again in a moment.");
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    const id = setInterval(() => {
      if (++tries.current > 12) return clearInterval(id);
      void check(false);
    }, 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mt-4">
      <button type="button" onClick={() => check(true)} disabled={checking} className="btn btn-secondary" data-testid="check-again">{checking ? "Checking…" : "Check again"}</button>
      {note && <p className="mt-3 text-sm text-muted" role="status">{note}</p>}
    </div>
  );
}

/** Clear the saved cart once, when the order is confirmed paid. */
export function ClearCartOnPaid({ orderRef }: { orderRef: string }) {
  useEffect(() => {
    const k = `am_cleared_${orderRef}`;
    try {
      if (localStorage.getItem(k)) return;
      localStorage.setItem(k, "1");
    } catch {}
    cart.clear();
  }, [orderRef]);
  return null;
}

export function ContactForm({ token, phone, whatsapp }: { token: string; phone: string; whatsapp: string | null }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setState("sending");
    setError(null);
    const r = await fetch(`/api/orders/${token}/contact`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: fd.get("reason"), message: fd.get("message") }) });
    if (r.ok) {
      setState("sent");
      announce("Message sent to Ammima's kitchen.");
    } else {
      setState("idle");
      setError((await r.json().catch(() => ({}))).error ?? "Couldn't send. Please call us instead.");
    }
  }
  if (state === "sent") return <p className="rounded-xl bg-leaf-soft p-3 text-leaf" role="status">Thanks — we&rsquo;ve received your message and will get back to you shortly.</p>;
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div>
        <label htmlFor="reason" className="label">What&rsquo;s wrong?</label>
        <select id="reason" name="reason" className="field" defaultValue="LATE">
          <option value="LATE">My order is late</option>
          <option value="INCORRECT">Something is wrong or missing</option>
          <option value="DAMAGED">It arrived damaged</option>
          <option value="OTHER">Something else</option>
        </select>
      </div>
      <div>
        <label htmlFor="message" className="label">Message</label>
        <textarea id="message" name="message" rows={3} className="field" required minLength={5} maxLength={1000} aria-invalid={!!error} aria-describedby={error ? "contact-err" : undefined} />
        {error && <p id="contact-err" className="error-text" role="alert">{error}</p>}
      </div>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send to the kitchen"}</button>
        <a className="btn btn-secondary" href={`tel:${phone.replace(/\s/g, "")}`}>Call {phone}</a>
        {whatsapp && <a className="btn btn-secondary" href={`https://wa.me/${whatsapp}`} rel="noopener">WhatsApp</a>}
      </div>
    </form>
  );
}
