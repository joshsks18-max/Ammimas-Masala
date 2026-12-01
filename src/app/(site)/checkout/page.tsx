import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { razorpayConfigured } from "@/lib/razorpay";
import { CheckoutClient } from "./CheckoutClient";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const settings = await getSettings();
  return (
    <CheckoutClient
      online={razorpayConfigured()}
      cod={settings.payments.codEnabled}
      codMaxPaise={settings.payments.codMaxPaise}
    />
  );
}
