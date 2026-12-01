"use client";

import { useEffect, useRef, useState } from "react";

const FIELDS = [
  { name: "name", label: "Name", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone (optional)", inputMode: "tel" as const, autoComplete: "tel-national", optional: true },
  { name: "subject", label: "Subject" },
];

export function ContactForm() {
  const started = useRef(0);
  useEffect(() => {
    started.current = Date.now();
  }, []);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  if (sent)
    return (
      <div className="rounded-3xl bg-white p-8" role="status">
        <p className="font-display text-3xl">Message sent</p>
        <p className="mt-2 text-ink-soft">Thanks for writing. We&rsquo;ll reply to the email you gave us.</p>
      </div>
    );

  return (
    <form
      noValidate
      className="grid gap-5 rounded-3xl bg-white p-6 sm:grid-cols-2 sm:p-8"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const body = Object.fromEntries(fd.entries()) as Record<string, string>;
        const local: Record<string, string> = {};
        if (body.name.trim().length < 2) local.name = "Enter your name.";
        if (!/^\S+@\S+\.\S+$/.test(body.email)) local.email = "Enter a valid email address.";
        if (body.subject.trim().length < 3) local.subject = "Add a subject.";
        if (body.message.trim().length < 10) local.message = "Tell us a little more (at least 10 characters).";
        if (Object.keys(local).length) {
          setErrors(local);
          document.getElementById(`c-${Object.keys(local)[0]}`)?.focus();
          return;
        }
        setBusy(true);
        setErrors({});
        setError("");
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, website: body.website || undefined, startedAt: started.current }),
        });
        const data = await res.json().catch(() => ({}));
        setBusy(false);
        if (res.ok) setSent(true);
        else {
          setErrors(data.fieldErrors ?? {});
          setError(data.error ?? "Couldn't send your message. Try again.");
        }
      }}
    >
      {FIELDS.map((f) => (
        <div key={f.name} className="field">
          <label htmlFor={`c-${f.name}`}>{f.label}</label>
          <input
            id={`c-${f.name}`}
            name={f.name}
            type={f.type ?? "text"}
            inputMode={f.inputMode}
            autoComplete={f.autoComplete}
            required={!f.optional}
            className="input"
            aria-invalid={Boolean(errors[f.name])}
            aria-describedby={errors[f.name] ? `c-${f.name}-err` : undefined}
          />
          {errors[f.name] && (
            <p id={`c-${f.name}-err`} className="field-error">
              {errors[f.name]}
            </p>
          )}
        </div>
      ))}
      <div className="field sm:col-span-2">
        <label htmlFor="c-message">Message</label>
        <textarea id="c-message" name="message" required className="input min-h-36" aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "c-message-err" : undefined} />
        {errors.message && (
          <p id="c-message-err" className="field-error">
            {errors.message}
          </p>
        )}
      </div>
      {/* Honeypot: hidden from people and screen readers, filled by bots. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="c-website">Website</label>
        <input id="c-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {error && (
        <p className="text-sm font-medium text-chilli sm:col-span-2" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary sm:col-span-2 sm:justify-self-start" disabled={busy}>
        {busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
