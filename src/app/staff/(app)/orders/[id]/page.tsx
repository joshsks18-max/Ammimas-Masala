import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { nowMs } from "@/lib/clock";
import { requireStaff } from "@/lib/auth/session";
import { getSettings } from "@/lib/catalog";
import { formatIST, istLocalValue } from "@/lib/hours";
import { formatINR } from "@/lib/money";
import { nextStatus, statusLabel } from "@/lib/orders/status";
import { AcceptForm, AdvanceForm, CancelForm, EtaForm, HandledButton, NoteForm } from "@/components/staff-ui";

export default async function StaffOrder({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  const [o, s] = await Promise.all([
    db.order.findUnique({
      where: { id },
      include: { items: true, events: { orderBy: { createdAt: "desc" }, include: { staff: { select: { name: true } } } }, payments: true, contactRequests: { orderBy: { createdAt: "desc" } }, notifications: true },
    }),
    getSettings(),
  ]);
  // Kitchen never sees unpaid orders.
  if (!o || o.status === "PENDING_PAYMENT" || o.status === "EXPIRED") notFound();
  const next = nextStatus(o.status, o.fulfillment);
  const canCancel = user.role === "OWNER" && ["PAID", "ACCEPTED", "PACKING", "READY_FOR_PICKUP"].includes(o.status);
  const pay = o.payments.find((p) => p.status === "CAPTURED" || p.status === "REFUNDED");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-semibold">{o.ref}</h1>
          <p className="text-muted">{statusLabel(o.status, o.fulfillment)} · {o.fulfillment === "PICKUP" ? "Pickup" : "Delivery"} · Paid {o.paidAt ? formatIST(o.paidAt) : "—"}</p>
        </div>
        {o.contactRequests.filter((c) => !c.handledAt).map((c) => (
          <div key={c.id} className="rounded-2xl border-2 border-chilli bg-chilli/5 p-4" role="note">
            <p className="font-semibold text-chilli">Customer says: {c.reason.toLowerCase()} — {formatIST(c.createdAt)}</p>
            <p className="mt-1">{c.message}</p>
            <HandledButton id={c.id} />
          </div>
        ))}
        <section className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="text-lg font-semibold">Items</h2>
          <ul className="mt-2 divide-y divide-line">
            {o.items.map((i) => (
              <li key={i.id} className="flex justify-between py-2">
                <span><strong>{i.quantity} ×</strong> {i.productName} — {i.variantLabel}{(i.modifiers as { name: string }[]).map((m) => <span key={m.name} className="ml-2 rounded bg-ivory px-1.5 text-sm">{m.name}</span>)}</span>
                <span>{formatINR(i.lineTotalPaise)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-right">Delivery {formatINR(o.deliveryFeePaise)} · <strong>Total {formatINR(o.totalPaise)}</strong></p>
          {o.notes && <p className="mt-2 rounded-lg bg-brass-soft/60 p-2"><strong>Customer note:</strong> {o.notes}</p>}
        </section>
        <section className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="text-lg font-semibold">Customer & fulfilment</h2>
          <p className="mt-1">{o.customerName} · <a className="underline" href={`tel:${o.phone}`}>{o.phone}</a> · {o.email}</p>
          {o.fulfillment === "DELIVERY" ? (
            <p className="mt-1">{[o.addressLine1, o.addressLine2, o.landmark, o.city, o.state, o.pincode].filter(Boolean).join(", ")} <span className="text-muted">({o.deliveryZoneName})</span></p>
          ) : (
            <p className="mt-1">Pickup at {s.pickupAddress}</p>
          )}
          <p className="mt-1"><strong>Promised:</strong> {o.promisedAt ? formatIST(o.promisedAt) : "—"} {o.promisedNote && <span className="text-muted">({o.promisedNote})</span>}</p>
          {o.courierTrackingNo && <p>Courier: {o.courierName} {o.courierTrackingNo}</p>}
          <p className="mt-1 text-sm text-muted">Payment: {pay ? `${pay.status} · ${pay.provider} ${pay.providerPaymentId}` : "—"}</p>
        </section>
        <section>
          <h2 className="text-lg font-semibold">History</h2>
          <ul className="mt-2 space-y-2">
            {o.events.map((e) => (
              <li key={e.id} className="rounded-xl border border-line bg-paper p-3 text-sm">
                <p>{e.message}</p>
                <p className="text-xs text-muted">{formatIST(e.createdAt)} · {e.source}{e.staff ? ` (${e.staff.name})` : ""}{e.visibleToCustomer ? "" : " · internal"}</p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Emails: {o.notifications.map((n) => `${n.kind} ${n.status}${n.attempts > 1 ? ` (${n.attempts} tries)` : ""}`).join(" · ") || "none"}</p>
        </section>
      </div>
      <aside className="space-y-4">
        <div className="rounded-2xl border border-line bg-paper p-4">
          {o.status === "PAID" && <AcceptForm orderId={o.id} suggested={istLocalValue(o.promisedAt ?? new Date(nowMs() + 2 * 3600000))} />}
          {o.status !== "PAID" && next && <AdvanceForm orderId={o.id} status={o.status} nextLabel={statusLabel(next, o.fulfillment)} isDeliveryDispatch={next === "OUT_FOR_DELIVERY"} />}
          {!next && <p className="text-muted">No further steps.</p>}
        </div>
        {["ACCEPTED", "PACKING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(o.status) && <div className="rounded-2xl border border-line bg-paper p-4"><EtaForm orderId={o.id} current={istLocalValue(o.promisedAt ?? new Date())} /></div>}
        <div className="rounded-2xl border border-line bg-paper p-4"><NoteForm orderId={o.id} /></div>
        {canCancel && <div className="rounded-2xl border border-chilli/40 bg-paper p-4"><p className="mb-2 text-sm font-semibold">Owner only</p><CancelForm orderId={o.id} /></div>}
      </aside>
    </div>
  );
}
