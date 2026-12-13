import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { mockGatewayEnabled } from "@/lib/env";
import { formatINR } from "@/lib/money";

export const metadata: Metadata = { title: "Test payment gateway", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TestGateway({ params }: { params: Promise<{ orderId: string }> }) {
  if (!mockGatewayEnabled()) notFound();
  const { orderId } = await params;
  const o = await db.mockGatewayOrder.findUnique({ where: { id: orderId } });
  if (!o) notFound();
  const btn = "flex min-h-12 w-full items-center justify-between rounded-xl border-2 px-4 text-left font-semibold";
  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <p className="rounded-lg bg-ink px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-brass">Test mode · local Razorpay simulator · no real money</p>
      <h1 className="mt-6 text-2xl font-semibold">Pay Ammima&rsquo;s Masala</h1>
      <p className="mt-1 text-muted">Order {o.receipt} · <strong className="text-ink" data-testid="gateway-amount">{formatINR(o.amount)}</strong></p>
      <form method="post" action="/api/test-gateway/pay" className="mt-6 space-y-3">
        <input type="hidden" name="order_id" value={o.id} />
        <input type="hidden" name="network" value="RuPay" />
        <p className="text-sm font-semibold">Simulated RuPay card (test mode — no card details are collected)</p>
        <button name="outcome" value="success" className={`${btn} border-leaf bg-leaf-soft`} data-testid="gw-success">Pay {formatINR(o.amount)} <span className="text-sm font-normal">succeeds</span></button>
        <button name="outcome" value="decline" className={`${btn} border-chilli/50`} data-testid="gw-decline">Use card that is declined <span className="text-sm font-normal">bank declines</span></button>
        <button name="outcome" value="pending" className={`${btn} border-line`} data-testid="gw-pending">Approve later in UPI app <span className="text-sm font-normal">delayed</span></button>
        <button name="outcome" value="cancel" className={`${btn} border-line`} data-testid="gw-cancel">Cancel and return to store</button>
      </form>
    </main>
  );
}
