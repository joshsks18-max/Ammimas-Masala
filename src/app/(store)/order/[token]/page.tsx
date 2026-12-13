// Private order confirmation + tracking page. Access requires the unguessable token in the URL
// (256-bit, stored only as a hash). Timeline entries come only from saved staff/provider events.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClearCartOnPaid, ContactForm, PendingPayment } from "@/components/order-live";
import { getSettings } from "@/lib/catalog";
import { formatIST, formatISTDate } from "@/lib/hours";
import { formatINR } from "@/lib/money";
import { findOrderByToken } from "@/lib/orders/lookup";
import { customerTimeline, statusLabel } from "@/lib/orders/status";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [order, s] = await Promise.all([findOrderByToken(token), getSettings()]);
  if (!order) notFound();

  const latestPay = order.payments[0];
  const declined = order.status === "PENDING_PAYMENT" && latestPay?.status === "FAILED";
  const pending = order.status === "PENDING_PAYMENT" && !declined;
  const paidLike = !["PENDING_PAYMENT", "EXPIRED"].includes(order.status);
  const timeline = customerTimeline(order.fulfillment);
  const reached = new Map(order.events.filter((e) => e.status).map((e) => [e.status!, e.createdAt]));
  const currentIdx = timeline.indexOf(order.status);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      {paidLike && <ClearCartOnPaid orderRef={order.ref} />}
      <p className="text-sm font-semibold uppercase tracking-wider text-brass-deep">Order {order.ref}</p>

      {pending && (
        <section aria-labelledby="h" className="mt-2">
          <h1 id="h" className="text-3xl font-semibold">Confirming your payment…</h1>
          <p className="mt-2 text-muted" role="status">We&rsquo;re waiting for the payment provider to confirm. Nothing is sent to the kitchen until it does. If you&rsquo;ve paid, you can safely close this page — we&rsquo;ll email your receipt to {maskEmail(order.email)}.</p>
          <PendingPayment token={token} />
          <p className="mt-4 text-sm"><Link className="underline" href={`/pay/${token}`}>Haven&rsquo;t paid yet? Return to payment</Link></p>
        </section>
      )}

      {declined && (
        <section aria-labelledby="h" className="mt-2">
          <h1 id="h" className="text-3xl font-semibold">Payment didn&rsquo;t go through</h1>
          <p className="mt-2 rounded-xl bg-chilli/10 p-3 text-chilli" role="alert" data-testid="payment-declined">
            {latestPay?.errorDescription ?? "Your payment was declined."} No money was taken and nothing was sent to the kitchen.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/pay/${token}`} className="btn btn-primary" data-testid="retry-payment">Try again</Link>
            <Link href="/cart" className="btn btn-secondary" data-testid="back-to-cart">Back to cart</Link>
          </div>
        </section>
      )}

      {order.status === "EXPIRED" && (
        <section aria-labelledby="h" className="mt-2">
          <h1 id="h" className="text-3xl font-semibold">Payment not completed</h1>
          <p className="mt-2 text-muted">We held your items for {s.reservationMinutes} minutes but didn&rsquo;t receive a payment, so nothing was charged or sent to the kitchen. Your cart is still saved.</p>
          <Link href="/cart" className="btn btn-primary mt-4">Return to cart</Link>
        </section>
      )}

      {paidLike && (
        <section aria-labelledby="h" className="mt-2">
          <h1 id="h" className="text-3xl font-semibold" data-testid="order-status-heading">
            {order.status === "PAID" ? "Thank you! Your order is confirmed." : statusLabel(order.status, order.fulfillment)}
          </h1>
          {order.status === "REFUND_PENDING" && <p className="mt-2 rounded-xl bg-brass-soft p-3">An item sold out before your payment was confirmed. We&rsquo;ve started a full refund of {formatINR(order.totalPaise)}.</p>}
          <p className="mt-2 text-muted">
            {order.fulfillment === "PICKUP" ? <>Pickup from <strong className="text-ink">{s.pickupAddress}</strong></> : <>Delivering to {order.city}, {order.state} {order.pincode}</>}
            {order.promisedAt && <> · {order.fulfillment === "PICKUP" ? "Collect" : "Expected by"} <strong className="text-ink" data-testid="promised-time">{order.fulfillment === "PICKUP" ? formatIST(order.promisedAt) : formatISTDate(order.promisedAt)}</strong></>}
          </p>
          {order.promisedNote && <p className="text-sm text-muted">{order.promisedNote}</p>}
          {order.courierTrackingNo && <p className="mt-1 text-sm">Courier: {order.courierName} · tracking no. <strong>{order.courierTrackingNo}</strong></p>}
          <p className="mt-2 text-sm text-muted">Bookmark this page — it&rsquo;s your private tracking link. We&rsquo;ve also emailed it to {maskEmail(order.email)}.</p>

          {!["CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(order.status) && (
            <ol className="mt-6 space-y-0" aria-label="Order progress" data-testid="timeline">
              {timeline.map((st, i) => {
                const at = reached.get(st);
                const done = i <= currentIdx;
                return (
                  <li key={st} className="relative flex gap-4 pb-6 last:pb-0" aria-current={i === currentIdx ? "step" : undefined}>
                    {i < timeline.length - 1 && <span aria-hidden="true" className={`absolute left-[11px] top-6 h-full w-0.5 ${i < currentIdx ? "bg-leaf" : "bg-line"}`} />}
                    <span aria-hidden="true" className={`relative z-10 mt-0.5 grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${done ? "bg-leaf text-white" : "border-2 border-line bg-paper"}`}>{done ? "✓" : ""}</span>
                    <div>
                      <p className={`font-semibold ${done ? "" : "text-muted"}`}>{statusLabel(st, order.fulfillment)}<span className="sr-only">{done ? " — done" : " — not yet"}</span></p>
                      {at && <p className="text-sm text-muted"><time dateTime={at.toISOString()}>{formatIST(at)}</time></p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}

      <section aria-labelledby="updates" className="mt-8">
        <h2 id="updates" className="text-xl font-semibold">Updates</h2>
        <ul className="mt-3 space-y-3" data-testid="updates">
          {[...order.events].reverse().map((e) => (
            <li key={e.id} className="rounded-xl border border-line bg-paper p-3">
              <p>{e.message}</p>
              <p className="text-xs text-muted"><time dateTime={e.createdAt.toISOString()}>{formatIST(e.createdAt)}</time> · {e.source === "STAFF" ? "Ammima's kitchen" : e.source === "PROVIDER" ? "Payment provider" : e.source === "CUSTOMER" ? "You" : "Store"}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="items" className="mt-8 rounded-3xl border border-line bg-paper p-5">
        <h2 id="items" className="text-xl font-semibold">Your items</h2>
        <ul className="mt-3 divide-y divide-line">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-4 py-2">
              <div>
                <p className="font-medium">{i.quantity} × {i.productName}</p>
                <p className="text-sm text-muted">{[i.variantLabel, ...(i.modifiers as { name: string }[]).map((m) => m.name)].join(" · ")}</p>
              </div>
              <p className="font-medium">{formatINR(i.lineTotalPaise)}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
          <div className="flex justify-between"><dt>Items</dt><dd>{formatINR(order.subtotalPaise)}</dd></div>
          <div className="flex justify-between"><dt>{order.fulfillment === "PICKUP" ? "Pickup" : "Delivery"}</dt><dd>{order.deliveryFeePaise ? formatINR(order.deliveryFeePaise) : "Free"}</dd></div>
          <div className="flex justify-between text-base font-semibold"><dt>Total {paidLike ? "paid" : ""}</dt><dd data-testid="order-total">{formatINR(order.totalPaise)}</dd></div>
          <div className="flex justify-between text-muted"><dt>Includes GST</dt><dd>{formatINR(order.taxIncludedPaise)}</dd></div>
        </dl>
      </section>

      {paidLike && (
        <section aria-labelledby="help" className="mt-8">
          <h2 id="help" className="text-xl font-semibold">Order late or not right?</h2>
          <p className="mb-3 mt-1 text-sm text-muted">Tell us and Ammima&rsquo;s kitchen will get back to you.</p>
          <ContactForm token={token} phone={s.contactPhone} whatsapp={s.contactWhatsapp} />
        </section>
      )}
    </div>
  );
}

function maskEmail(e: string) {
  const [u, d] = e.split("@");
  return `${u.slice(0, 2)}${"•".repeat(Math.max(1, u.length - 2))}@${d}`;
}
