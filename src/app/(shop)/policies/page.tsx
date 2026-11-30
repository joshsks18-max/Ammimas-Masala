import type { Metadata } from "next";
import { loadSettings } from "@/lib/catalog";
import { formatINR } from "@/lib/money";
import { isStaging } from "@/lib/site";

export const metadata: Metadata = {
  title: "Shipping, Refunds & Privacy",
  description: "Delivery areas and fees, pickup, cancellations, refunds and how Ammima's Masala handles your personal data.",
  alternates: { canonical: "/policies" },
};

export default async function Policies() {
  const s = await loadSettings();
  return (
    <div className="container" style={{ maxWidth: 760, padding: "24px 18px 48px" }}>
      <h1>Shipping, refunds &amp; privacy</h1>
      {(isStaging() || !s.approvals.policies) && <div className="alert alert-warn" role="note"><strong>Draft policy — awaiting owner approval.</strong> The wording below is a sample and must be reviewed before launch.</div>}
      <h2>Delivery</h2>
      <p>We ship across India by courier. Orders placed before {s.delivery.dispatchCutoff} on a kitchen day are dispatched the same day; otherwise on the next kitchen day.</p>
      <ul>
        {s.delivery.zones.map((z) => (
          <li key={z.key}><strong>{z.label}</strong>: {z.feePaise ? `${formatINR(z.feePaise)}${z.freeAbovePaise ? ` (free above ${formatINR(z.freeAbovePaise)})` : ""}` : "free"} · usually {z.etaDays[0]}–{z.etaDays[1]} days after dispatch</li>
        ))}
      </ul>
      <p>We can&apos;t deliver to Army/Field Post Office (APO/FPO) PIN codes.</p>
      <h2>Pickup</h2>
      <p>Choose a collection time at checkout. Please bring your order reference.</p>
      <h2>Cancellations &amp; refunds</h2>
      <p>Because our products are freshly prepared food items, orders can be cancelled for a full refund until our kitchen accepts them. If an item arrives damaged or incorrect, report it from your tracking page within 48 hours with a photo and we&apos;ll replace it or refund you. Refunds go back to the original payment method and usually take 5–7 working days.</p>
      <p>If a payment arrives for an item that has sold out, we refund it in full automatically and do not send the order to the kitchen.</p>
      <h2>Privacy</h2>
      <p>We collect your name, phone, email and delivery address only to fulfil and support your order. Card, UPI and bank details are entered on Razorpay&apos;s secure checkout and never reach our servers. We don&apos;t use advertising trackers. Your private tracking link is never sent to our servers in web logs. To have your data deleted, email {s.business.email}.</p>
    </div>
  );
}
