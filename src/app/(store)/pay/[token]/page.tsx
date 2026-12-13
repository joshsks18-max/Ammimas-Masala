import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RazorpayLauncher } from "@/components/razorpay-launcher";
import { env } from "@/lib/env";
import { formatINR } from "@/lib/money";
import { findOrderByToken } from "@/lib/orders/lookup";
import { paymentProvider } from "@/lib/payments";
import { nowMs } from "@/lib/clock";

export const metadata: Metadata = { title: "Secure payment", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await findOrderByToken(token);
  if (!order) notFound();
  if (order.status !== "PENDING_PAYMENT") redirect(`/order/${token}`);
  const pay = order.payments[0];
  if (!pay) redirect(`/order/${token}`);
  const provider = paymentProvider();
  const hosted = provider.hostedCheckoutUrl(pay.providerOrderId);
  const secondsLeft = Math.floor((order.reservationExpiresAt.getTime() - nowMs()) / 1000) - 60;
  if (secondsLeft < 60) redirect(`/order/${token}`);

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-3xl font-semibold">Pay for order {order.ref}</h1>
      <p className="mt-2 text-muted">Your items are reserved for about {Math.floor(secondsLeft / 60)} minutes.</p>
      <div className="mt-6 rounded-3xl border border-line bg-paper p-5">
        <p className="flex justify-between text-lg"><span>Total to pay</span><strong data-testid="pay-total">{formatINR(order.totalPaise)}</strong></p>
        <p className="mt-1 text-sm text-muted">Pay with RuPay, UPI, Visa, Mastercard or net banking on Razorpay&rsquo;s secure page.</p>
        <div className="mt-5">
          {hosted ? (
            <Link href={hosted} className="btn btn-primary w-full text-lg" data-testid="pay-button">Pay {formatINR(order.totalPaise)} securely</Link>
          ) : (
            <RazorpayLauncher keyId={provider.keyId} orderId={pay.providerOrderId} amount={order.totalPaise} name={order.customerName} email={order.email} contact={order.phone} callbackUrl={`${env().APP_URL}/api/payments/callback`} timeoutSec={secondsLeft} label={`Pay ${formatINR(order.totalPaise)} securely`} />
          )}
        </div>
      </div>
      <p className="mt-4 text-sm"><Link href="/cart" className="underline">Back to cart</Link> — nothing has been charged yet.</p>
    </div>
  );
}
