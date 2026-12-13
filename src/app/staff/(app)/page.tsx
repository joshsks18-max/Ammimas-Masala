import Link from "next/link";
import { db } from "@/lib/db";
import { nowMs } from "@/lib/clock";
import { getSettings } from "@/lib/catalog";
import { formatIST, istLocalValue } from "@/lib/hours";
import { formatINR } from "@/lib/money";
import { KITCHEN_STATUSES, nextStatus, statusLabel } from "@/lib/orders/status";
import { AcceptForm, AdvanceForm, AutoRefresh, PauseToggle } from "@/components/staff-ui";

export default async function Orders() {
  const [orders, s] = await Promise.all([
    db.order.findMany({ where: { status: { in: KITCHEN_STATUSES } }, include: { items: true, contactRequests: { where: { handledAt: null } } }, orderBy: [{ paidAt: "asc" }] }),
    getSettings(),
  ]);
  const newOnes = orders.filter((o) => o.status === "PAID");
  const rest = orders.filter((o) => o.status !== "PAID");
  return (
    <>
      <AutoRefresh newCount={newOnes.length} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Orders</h1>
        <PauseToggle paused={s.orderingPaused} />
      </div>
      <p className="mt-1 text-sm text-muted">Only paid orders appear here. This page refreshes every 15 seconds.</p>
      <section aria-labelledby="new" className="mt-6">
        <h2 id="new" className="text-xl font-semibold">New — needs accepting ({newOnes.length})</h2>
        {!newOnes.length && <p className="mt-2 text-muted">No new orders.</p>}
        <ul className="mt-3 grid gap-4 lg:grid-cols-2">{newOnes.map((o) => <OrderCard key={o.id} o={o} />)}</ul>
      </section>
      <section aria-labelledby="prog" className="mt-10">
        <h2 id="prog" className="text-xl font-semibold">In progress ({rest.length})</h2>
        <ul className="mt-3 grid gap-4 lg:grid-cols-2">{rest.map((o) => <OrderCard key={o.id} o={o} />)}</ul>
      </section>
      <p className="mt-10 text-sm"><Link href="/staff/orders/history" className="underline">Completed & cancelled orders</Link></p>
    </>
  );
}

type O = Awaited<ReturnType<typeof db.order.findMany<{ include: { items: true; contactRequests: true } }>>>[number];

function OrderCard({ o }: { o: O }) {
  const next = nextStatus(o.status, o.fulfillment);
  const suggested = istLocalValue(o.promisedAt ?? new Date(nowMs() + 2 * 3600000));
  return (
    <li className={`rounded-2xl border-2 bg-paper p-4 ${o.status === "PAID" ? "border-brass" : "border-line"}`} data-testid="staff-order" data-ref={o.ref}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href={`/staff/orders/${o.id}`} className="text-xl font-bold underline-offset-2 hover:underline">{o.ref}</Link>
          <p className="text-sm text-muted">Paid {o.paidAt ? formatIST(o.paidAt) : "—"} · {formatINR(o.totalPaise)}</p>
        </div>
        <div className="text-right">
          <p className={`rounded-full px-3 py-1 text-sm font-semibold ${o.fulfillment === "PICKUP" ? "bg-leaf-soft text-leaf" : "bg-brass-soft"}`}>{o.fulfillment === "PICKUP" ? "PICKUP" : `DELIVERY · ${o.pincode}`}</p>
          <p className="mt-1 text-sm font-semibold">{statusLabel(o.status, o.fulfillment)}</p>
        </div>
      </div>
      <p className="mt-2 text-sm"><strong>Promised:</strong> {o.promisedAt ? formatIST(o.promisedAt) : "—"}{o.promisedNote ? ` · ${o.promisedNote}` : ""}</p>
      <ul className="mt-2 space-y-1 border-t border-line pt-2">
        {o.items.map((i) => (
          <li key={i.id}><strong>{i.quantity} ×</strong> {i.productName} — {i.variantLabel}{(i.modifiers as { name: string }[]).length ? <span className="text-sm text-muted"> · {(i.modifiers as { name: string }[]).map((m) => m.name).join(", ")}</span> : null}</li>
        ))}
      </ul>
      {o.notes && <p className="mt-2 rounded-lg bg-brass-soft/60 p-2 text-sm"><strong>Customer note:</strong> {o.notes}</p>}
      {o.contactRequests.length > 0 && <p className="mt-2 rounded-lg bg-chilli/10 p-2 text-sm font-semibold text-chilli">Customer message waiting — open order</p>}
      <div className="mt-3">
        {o.status === "PAID" ? <AcceptForm orderId={o.id} suggested={suggested} /> : next ? <AdvanceForm orderId={o.id} status={o.status} nextLabel={statusLabel(next, o.fulfillment)} isDeliveryDispatch={next === "OUT_FOR_DELIVERY"} /> : null}
      </div>
    </li>
  );
}
