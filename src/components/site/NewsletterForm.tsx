"use client";

import { useState } from "react";

export function NewsletterForm() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setState("busy");
        const res = await fetch("/api/newsletter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: fd.get("email"), website: fd.get("website") || undefined }),
        });
        const data = await res.json().catch(() => ({}));
        setState(res.ok ? "done" : "error");
        setMsg(res.ok ? "You're subscribed. We'll write when there's something worth cooking." : data.error ?? "Couldn't subscribe. Try again.");
      }}
    >
      <label htmlFor="nl-email" className="text-sm font-bold text-white">
        Recipes and new batches, by email
      </label>
      <div className="mt-3 flex gap-2">
        <input id="nl-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="input min-h-11 border-white/20 bg-white/10 text-white placeholder:text-mauve" />
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        <button className="btn min-h-11 bg-lavender text-plum-deep hover:bg-white" disabled={state === "busy"}>
          Subscribe
        </button>
      </div>
      <p className="mt-2 min-h-5 text-xs" aria-live="polite">
        {msg}
      </p>
    </form>
  );
}
