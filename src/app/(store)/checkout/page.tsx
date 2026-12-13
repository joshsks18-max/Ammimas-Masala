import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout-form";
import { getSettings } from "@/lib/catalog";
import { pickupSlots } from "@/lib/hours";
import { hoursConfig, storeStatus } from "@/lib/store";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const [s, cfg, status] = await Promise.all([getSettings(), hoursConfig(), storeStatus()]);
  const slots = s.pickupEnabled ? pickupSlots(cfg).map((x) => ({ value: x.start.toISOString(), label: x.label })) : [];
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-4xl font-semibold">Checkout</h1>
      <CheckoutForm pickupEnabled={s.pickupEnabled} deliveryEnabled={s.deliveryEnabled} pickupAddress={s.pickupAddress} pickupMapUrl={s.pickupMapUrl} slots={slots} canOrder={status.canOrder} closedReason={status.reason} />
    </div>
  );
}
