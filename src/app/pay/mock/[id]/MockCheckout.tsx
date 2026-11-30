"use client";
import { useState } from "react";

/**
 * Test cards mirror Razorpay's documented test-mode behaviour. The card number is interpreted in the browser
 * only to pick a scenario — it is never sent to any server.
 */
const SCENARIOS: Record<string, "success" | "declined" | "pending"> = {
  "6074820000000006": "success",  // RuPay test card
  "4111111111111111": "success",  // Visa test card
  "4000000000000002": "declined",
  "4000000000003220": "pending",  // bank confirms later
};
const VPAS: Record<string, "success" | "declined" | "pending"> = { "success@razorpay": "success", "failure@razorpay": "declined", "pending@razorpay": "pending" };

export function MockCheckout({ providerOrderId }: { providerOrderId: string }) {
  const [method, setMethod] = useState<"card" | "upi">("card");
  const [card, setCard] = useState("6074 8200 0000 0006");
  const [vpa, setVpa] = useState("success@razorpay");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const token = typeof window !== "undefined" ? new URLSearchParams(window.location.hash.slice(1)).get("t") ?? "" : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const scenario = method === "card" ? SCENARIOS[card.replace(/\s/g, "")] : VPAS[vpa.trim()];
    if (!scenario) { setErr(method === "card" ? "Use a test card listed below." : "Use a test UPI ID listed below."); return; }
    setBusy(true);
    const res = await fetch("/api/mock-gateway/pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ providerOrderId, scenario, method }) });
    const r = await res.json();
    if (!res.ok) { setErr(r.error ?? "Gateway error"); setBusy(false); return; }
    if (r.status === "failed") { window.location.assign("/checkout?payment=declined"); return; }
    window.location.assign(`/checkout/return#t=${encodeURIComponent(token)}&oid=${providerOrderId}&pid=${r.paymentId}&sig=${r.signature}`);
  }

  const lbl = { display: "block", fontWeight: 600, margin: "10px 0 4px" } as const;
  const inp = { width: "100%", minHeight: 48, padding: "10px 12px", borderRadius: 8, border: "2px solid #cbd5e1", fontSize: "1rem" } as const;
  return (
    <form onSubmit={submit}>
      <div role="radiogroup" aria-label="Payment method" style={{ display: "flex", gap: 8 }}>
        {(["card", "upi"] as const).map((m) => (
          <label key={m} style={{ flex: 1, padding: 10, border: `2px solid ${method === m ? "#1d4ed8" : "#cbd5e1"}`, borderRadius: 8, textAlign: "center", fontWeight: 700, cursor: "pointer" }}>
            <input type="radio" name="m" checked={method === m} onChange={() => setMethod(m)} style={{ marginRight: 6 }} />{m === "card" ? "Card / RuPay" : "UPI"}
          </label>
        ))}
      </div>
      {method === "card" ? (
        <>
          <label style={lbl} htmlFor="cc">Card number</label>
          <input id="cc" style={inp} inputMode="numeric" autoComplete="off" value={card} onChange={(e) => setCard(e.target.value)} />
          <p style={{ fontSize: ".8rem", color: "#4b5563" }}>RuPay 6074 8200 0000 0006 or Visa 4111 1111 1111 1111 → success · 4000 0000 0000 0002 → declined · 4000 0000 0000 3220 → delayed confirmation. Any future expiry, any CVV.</p>
        </>
      ) : (
        <>
          <label style={lbl} htmlFor="vpa">UPI ID</label>
          <input id="vpa" style={inp} autoComplete="off" value={vpa} onChange={(e) => setVpa(e.target.value)} />
          <p style={{ fontSize: ".8rem", color: "#4b5563" }}>success@razorpay · failure@razorpay · pending@razorpay</p>
        </>
      )}
      {err && <p role="alert" style={{ color: "#b91c1c", fontWeight: 700 }}>{err}</p>}
      <button type="submit" disabled={busy} style={{ width: "100%", minHeight: 52, marginTop: 8, borderRadius: 10, border: 0, background: "#1d4ed8", color: "#fff", fontWeight: 800, fontSize: "1.05rem", cursor: "pointer" }}>{busy ? "Processing…" : "Pay now"}</button>
      <button type="button" onClick={() => window.location.assign("/checkout?payment=cancelled")} style={{ width: "100%", minHeight: 48, marginTop: 8, borderRadius: 10, border: "2px solid #cbd5e1", background: "#fff", fontWeight: 700, cursor: "pointer" }}>Cancel payment</button>
    </form>
  );
}
