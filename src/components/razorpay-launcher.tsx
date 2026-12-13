"use client";
// Opens Razorpay Checkout (hosted, PCI-DSS compliant). Card/RuPay/UPI details are entered in
// Razorpay's frame and never reach our servers. Redirect mode keeps UPI-intent flows reliable on phones.
import Script from "next/script";
import { useCallback, useState } from "react";

declare global {
  interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void } }
}

export function RazorpayLauncher(p: { keyId: string; orderId: string; amount: number; name: string; email: string; contact: string; callbackUrl: string; timeoutSec: number; label: string }) {
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = useCallback(() => {
    if (!window.Razorpay) return setErr("The payment window couldn't load. Check your connection and try again.");
    new window.Razorpay({
      key: p.keyId,
      order_id: p.orderId,
      amount: p.amount,
      currency: "INR",
      name: "Ammima's Masala",
      description: "Ghee, podi, masalas and pastes",
      prefill: { name: p.name, email: p.email, contact: p.contact },
      callback_url: p.callbackUrl,
      redirect: true,
      timeout: p.timeoutSec,
      theme: { color: "#2f4a2c" },
      config: { display: { preferences: { show_default_blocks: true } } },
    }).open();
  }, [p]);
  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onReady={() => setReady(true)} onError={() => setErr("The payment window couldn't load. Check your connection and try again.")} />
      <button type="button" onClick={open} disabled={!ready} className="btn btn-primary w-full text-lg" data-testid="pay-button">{ready ? p.label : "Loading secure checkout…"}</button>
      {err && <p role="alert" className="error-text">{err}</p>}
    </>
  );
}
