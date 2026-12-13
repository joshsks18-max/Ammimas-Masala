"use client";
import { useId, useState } from "react";
import { formatINR } from "@/lib/money";
import { useWishlist, wishlist } from "./wishlist-store";
import { announce } from "./announcer";

export function WishlistToggle({ slug, name }: { slug: string; name: string }) {
  const saved = useWishlist().includes(slug);
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => { wishlist.toggle(slug); announce(saved ? `${name} removed from your wishlist` : `${name} saved to your wishlist`); }}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper px-4 text-sm font-semibold hover:border-leaf"
      data-testid="wishlist-toggle"
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" className="text-chilli"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>
      {saved ? "Saved" : "Save for later"}
    </button>
  );
}

export function PinCheck({ note }: { note?: string }) {
  const uid = useId();
  const [pin, setPin] = useState("");
  const [res, setRes] = useState<null | { ok: true; zone: string; feePaise: number; etaDaysMin: number; etaDaysMax: number } | { ok: false; reason: string }>(null);
  const [busy, setBusy] = useState(false);
  async function check(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch(`/api/pincode?pin=${encodeURIComponent(pin)}`).then((x) => x.json()).catch(() => ({ ok: false, reason: "NETWORK" }));
    setRes(r);
    setBusy(false);
  }
  const msg = !res ? null : res.ok
    ? `We deliver to ${res.zone}. Usually ${res.etaDaysMin}–${res.etaDaysMax} days after dispatch. Delivery fee ${formatINR(res.feePaise)}, confirmed at checkout.`
    : res.reason === "INVALID_PIN" ? "Enter a 6-digit PIN code."
    : res.reason === "APS_PIN" ? "Couriers don't deliver to Army Postal Service PIN codes. Use a civilian address."
    : res.reason === "NETWORK" ? "Couldn't check right now. Try again."
    : "We can't deliver to this PIN code yet. Message us and we'll look for a way.";
  return (
    <form onSubmit={check} className="rounded-2xl border border-line p-4">
      <label htmlFor={`${uid}-pin`} className="label">Check delivery to your PIN code</label>
      <div className="flex gap-2">
        <input id={`${uid}-pin`} inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className="field max-w-40" aria-describedby={`${uid}-out`} />
        <button className="btn btn-secondary" disabled={busy || pin.length !== 6}>Check</button>
      </div>
      <p id={`${uid}-out`} role="status" className={`mt-2 text-sm ${res && !res.ok ? "text-chilli" : "text-muted"}`}>{msg ?? note}</p>
    </form>
  );
}

export function RestockForm({ slug, variants }: { slug: string; variants: { key: string; label: string }[] }) {
  const uid = useId();
  const [variantKey, setKey] = useState(variants[0]?.key);
  const [contact, setContact] = useState("");
  const [state, setState] = useState<{ s: "idle" | "busy" | "done" | "err"; e?: string }>({ s: "idle" });
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState({ s: "busy" });
    const isEmail = contact.includes("@");
    const r = await fetch("/api/enquiries", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "RESTOCK", name: "Restock request", productSlug: slug, variantKey, phone: isEmail ? "" : contact, email: isEmail ? contact : "", consentToContact: true }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setState(r?.ok ? { s: "done" } : { s: "err", e: j.error ?? "That didn't send. Try again." });
  }
  if (state.s === "done") return <p role="status" className="rounded-xl bg-leaf-soft p-3 text-sm text-leaf">Thanks. We&rsquo;ll message you once when it&rsquo;s back.</p>;
  return (
    <form onSubmit={send} className="rounded-2xl border border-line bg-paper p-4">
      <p className="font-semibold">Tell me when it&rsquo;s back</p>
      {variants.length > 1 && (
        <div className="mt-2 flex gap-2">
          {variants.map((v) => (
            <label key={v.key} className="flex min-h-11 items-center gap-2 rounded-full border-2 border-line px-3 has-[:checked]:border-leaf">
              <input type="radio" name={`${uid}-v`} checked={variantKey === v.key} onChange={() => setKey(v.key)} className="accent-[#2f4a2c]" /> {v.label}
            </label>
          ))}
        </div>
      )}
      <label htmlFor={`${uid}-c`} className="label mt-3">Mobile number or email</label>
      <div className="flex flex-wrap gap-2">
        <input id={`${uid}-c`} value={contact} onChange={(e) => setContact(e.target.value)} className="field max-w-xs" autoComplete="email" aria-invalid={state.s === "err"} aria-describedby={`${uid}-n`} />
        <button className="btn btn-primary" disabled={state.s === "busy" || contact.trim().length < 5}>Notify me</button>
      </div>
      <p id={`${uid}-n`} className={`mt-2 text-xs ${state.s === "err" ? "text-chilli" : "text-muted"}`}>{state.s === "err" ? state.e : "Used only for this one message."}</p>
    </form>
  );
}
