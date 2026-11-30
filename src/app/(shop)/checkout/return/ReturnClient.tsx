"use client";
import { useEffect, useState } from "react";

/** Landing page after a hosted checkout redirects back. Verifies the signed result, then opens tracking. */
export function ReturnClient() {
  const [msg, setMsg] = useState("Confirming your payment with the bank…");
  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    const token = p.get("t");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state / fetches on mount
    if (!token) { setMsg("We couldn't read your payment result. Check your email for a confirmation, or contact us."); return; }
    fetch("/api/checkout/verify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, providerOrderId: p.get("oid"), paymentId: p.get("pid"), signature: p.get("sig") }),
    }).catch(() => {}).finally(() => window.location.replace(`/track#${token}`));
  }, []);
  return (
    <div className="container" style={{ padding: "64px 18px", textAlign: "center" }}>
      <p role="status" aria-live="polite"><span className="spinner" aria-hidden="true" /> {msg}</p>
    </div>
  );
}
