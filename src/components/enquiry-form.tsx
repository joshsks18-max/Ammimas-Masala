"use client";
import { useId, useState } from "react";

const KINDS = [
  ["GIFTING", "Gifts or festival hamper"],
  ["CORPORATE", "Corporate gifting"],
  ["WHOLESALE", "Wholesale for a shop, restaurant or caterer"],
] as const;
type Kind = (typeof KINDS)[number][0];

export function EnquiryForm({ initialKind = "GIFTING" }: { initialKind?: Kind }) {
  const uid = useId();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [state, setState] = useState<{ status: "idle" | "sending" | "sent" | "error"; error?: string; field?: string }>({ status: "idle" });

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState({ status: "sending" });
    const res = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, name: f.get("name"), phone: f.get("phone"), email: f.get("email"), business: f.get("business") || undefined, city: f.get("city") || undefined, message: f.get("message"), consentToContact: f.get("consent") === "on" }),
    }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) setState({ status: "sent" });
    else setState({ status: "error", error: j.error ?? "Your request didn't send. Check your connection and try again.", field: j.field });
  }

  if (state.status === "sent")
    return <p role="status" className="rounded-2xl bg-leaf-soft p-5 text-leaf">Request sent. We&rsquo;ll reply by phone or email with a quote.</p>;

  const err = (field: string) => (state.field === field ? state.error : undefined);
  const business = kind !== "GIFTING";
  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-describedby={state.status === "error" && !state.field ? `${uid}-err` : undefined}>
      <fieldset>
        <legend className="label">What do you need?</legend>
        <div className="space-y-2">
          {KINDS.map(([k, l]) => (
            <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 border-line bg-white/60 px-3 has-[:checked]:border-leaf has-[:checked]:bg-leaf-soft">
              <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} className="h-4 w-4 accent-[#2f4a2c]" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${uid}-name`} name="name" label="Your name" autoComplete="name" error={err("name")} required />
        {business && <Field id={`${uid}-biz`} name="business" label="Business name" autoComplete="organization" />}
        <Field id={`${uid}-phone`} name="phone" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel-national" error={err("phone")} hint="Phone or email, whichever you prefer" />
        <Field id={`${uid}-email`} name="email" label="Email" type="email" autoComplete="email" error={err("email")} />
        <Field id={`${uid}-city`} name="city" label="City" autoComplete="address-level2" />
      </div>
      <div>
        <label htmlFor={`${uid}-msg`} className="label">{business ? "Products and monthly quantities" : "What would you like, and by when?"}</label>
        <textarea id={`${uid}-msg`} name="message" rows={4} maxLength={1500} className="field" aria-invalid={!!err("message")} aria-describedby={err("message") ? `${uid}-msg-e` : undefined} />
        {err("message") && <p id={`${uid}-msg-e`} className="error-text">{err("message")}</p>}
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" className="mt-1 h-4 w-4 accent-[#2f4a2c]" aria-invalid={!!err("consentToContact")} />
        <span>Contact me about this request. We won&rsquo;t use your details for anything else.</span>
      </label>
      {err("consentToContact") && <p className="error-text">{err("consentToContact")}</p>}
      {state.status === "error" && !state.field && <p id={`${uid}-err`} role="alert" className="error-text">{state.error}</p>}
      <button className="btn btn-primary" disabled={state.status === "sending"}>{state.status === "sending" ? "Sending…" : "Send request"}</button>
    </form>
  );
}

function Field({ id, label, error, hint, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; hint?: string }) {
  const desc = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="field" aria-invalid={!!error} aria-describedby={desc} {...rest} />
      {hint && <p id={`${id}-h`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-e`} className="error-text">{error}</p>}
    </div>
  );
}
