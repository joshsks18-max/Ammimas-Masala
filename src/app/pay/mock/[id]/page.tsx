import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatINR } from "@/lib/money";
import { MockCheckout } from "./MockCheckout";

export const metadata: Metadata = { title: "Test payment gateway", robots: { index: false, follow: false } };

/** Simulated hosted checkout page. Only exists when PAYMENT_PROVIDER=mock and SITE_MODE is not live. */
export default async function MockPay({ params }: { params: Promise<{ id: string }> }) {
  if (process.env.SITE_MODE === "live" || (process.env.PAYMENT_PROVIDER ?? "mock") !== "mock") notFound();
  const { id } = await params;
  const [o] = await db.select().from(schema.mockGatewayOrders).where(eq(schema.mockGatewayOrders.id, id));
  if (!o) notFound();
  return (
    <main id="main" style={{ minHeight: "100svh", background: "#0f1f3d", color: "#fff", padding: "24px 16px" }}>
      <div style={{ maxWidth: 440, margin: "0 auto" }}>
        <p style={{ background: "#ffd54a", color: "#2a2000", padding: "8px 12px", borderRadius: 8, fontWeight: 700 }}>TEST MODE — simulated payment gateway. No real money moves.</p>
        <div style={{ background: "#fff", color: "#14213d", borderRadius: 16, padding: 20, marginTop: 12 }}>
          <p style={{ margin: 0, fontSize: ".9rem", color: "#4b5563" }}>Paying Ammima&apos;s Masala · {o.receipt}</p>
          <p style={{ fontSize: "2rem", fontWeight: 800, margin: "4px 0 16px" }}>{formatINR(o.amountPaise, { decimals: true })}</p>
          <MockCheckout providerOrderId={o.id} />
        </div>
      </div>
    </main>
  );
}
