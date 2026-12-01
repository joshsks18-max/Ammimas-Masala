"use client";

import { useState } from "react";

type Result =
  | { configured: false }
  | { configured: true; serviceable: boolean; etd: string | null; cod: boolean; couriers: number };

export function PincodeChecker({ grams = 500, tone = "light", id = "pin" }: { grams?: number; tone?: "light" | "dark"; id?: string }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; good?: boolean } | null>(null);

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[1-9][0-9]{5}$/.test(pin)) {
      setMsg({ text: "Enter a valid 6-digit PIN code." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/pincode?pin=${pin}&grams=${grams}`);
      const data = (await res.json()) as Result & { error?: string };
      if (!res.ok) setMsg({ text: data.error ?? "Couldn't check that PIN code. Try again." });
      else if (!data.configured)
        setMsg({ text: "We ship across India. A live delivery check isn't connected yet, so we'll confirm the delivery date after you order." });
      else if (data.serviceable)
        setMsg({ good: true, text: `Yes, we deliver to ${pin}${data.etd ? `. Estimated delivery by ${data.etd}` : ""}.` });
      else setMsg({ text: `Courier partners don't reach ${pin} right now. Message us and we'll find a way.` });
    } finally {
      setBusy(false);
    }
  };

  const dark = tone === "dark";
  return (
    <form onSubmit={check} className="grid gap-2" noValidate>
      <label htmlFor={id} className={`text-sm font-semibold ${dark ? "text-white" : ""}`}>
        Check delivery to your PIN code
      </label>
      <div className="flex max-w-sm gap-2">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          className={`input ${dark ? "border-white/25 bg-white/10 text-white placeholder:text-lavender/70" : ""}`}
          placeholder="600001"
          aria-describedby={`${id}-result`}
        />
        <button className={`btn ${dark ? "bg-lavender text-plum-deep hover:bg-white" : "btn-primary"}`} disabled={busy}>
          {busy ? "Checking…" : "Check"}
        </button>
      </div>
      <p id={`${id}-result`} aria-live="polite" className={`min-h-5 max-w-sm text-sm ${msg?.good ? (dark ? "text-lavender" : "text-coriander") : dark ? "text-lavender-soft" : "text-ink-soft"}`}>
        {msg?.text}
      </p>
    </form>
  );
}
