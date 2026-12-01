import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { formatGrams, formatINR, ORDER_STATUSES, STATUS_LABEL } from "@/lib/pricing";
import type { OrderEvent, OrderItem } from "@/lib/orders";
import { shiprocketConfigured } from "@/lib/shiprocket";
import { markCodCollected, pushToShiprocket, updateOrder } from "../../../actions";
import { Card, Flash, PageHead, StatusPill } from "../../ui";

export default async function AdminOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const [o] = await q<Record<string, unknown>>("SELECT * FROM orders WHERE id = $1", [id]);
  if (!o) notFound();
  const items = o.items as OrderItem[];
  const events = (o.events as OrderEvent[]) ?? [];
  const a = o.address as Record<string, string>;
  const free = items.reduce((s, i) => s + i.freeGrams, 0);
  return (
    <>
      <PageHead title={`Order ${id}`}>
        <div className="flex gap-2">
          <StatusPill status={o.status as string} />
          <StatusPill status={o.payment_status as string} />
        </div>
      </PageHead>
      <Flash searchParams={searchParams} />
      {Boolean(o.needs_attention) && (
        <p className="mb-6 rounded-xl bg-chilli/10 px-4 py-3 text-sm font-semibold text-chilli" role="alert">
          {o.needs_attention as string}
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="grid content-start gap-6">
          <Card title="Items to pack">
            <ul className="grid gap-3 text-sm">
              {items.map((i) => (
                <li key={i.variantId} className="flex justify-between gap-3 border-b border-mist pb-3">
                  <div>
                    <p className="font-semibold">{i.name}</p>
                    <p className="text-ink-soft">
                      {i.size} × {i.qty}
                      {i.freeGrams > 0 && <span className="offer-badge ml-2">+ {formatGrams(i.freeGrams)} FREE to include</span>}
                    </p>
                  </div>
                  <p className="tabular-nums">{formatINR(i.linePaise)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-4 grid gap-1 text-sm tabular-nums">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(o.subtotal_paise as number)}</dd></div>
              {free > 0 && <div className="flex justify-between"><dt>Complimentary quantity</dt><dd>{formatGrams(free)}, ₹0</dd></div>}
              {(o.discount_paise as number) > 0 && <div className="flex justify-between"><dt>Discount ({o.coupon_code as string})</dt><dd>−{formatINR(o.discount_paise as number)}</dd></div>}
              <div className="flex justify-between"><dt>Shipping</dt><dd>{formatINR(o.shipping_paise as number)}</dd></div>
              <div className="flex justify-between font-bold"><dt>Total</dt><dd>{formatINR(o.total_paise as number)}</dd></div>
              <div className="flex justify-between text-ink-soft"><dt>Payment</dt><dd>{o.payment_method === "cod" ? "Cash on Delivery" : `Razorpay ${o.razorpay_payment_id ?? ""}`}</dd></div>
            </dl>
            {o.payment_method === "cod" && o.payment_status === "cod" && (
              <form action={markCodCollected} className="mt-4">
                <input type="hidden" name="id" value={id} />
                <button className="btn btn-ghost min-h-10">Mark cash collected</button>
              </form>
            )}
          </Card>
          <Card title="Update status and shipping">
            <form action={updateOrder} className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={id} />
              <div className="field">
                <label htmlFor="status">Status</label>
                <select id="status" name="status" defaultValue={o.status as string} className="input">
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                  ))}
                </select>
                <p className="text-xs text-ink-soft">Cancelling returns the items to stock. Refund online payments from the Razorpay dashboard.</p>
              </div>
              <div className="field">
                <label htmlFor="courier">Courier</label>
                <input id="courier" name="courier" defaultValue={(o.courier as string) ?? ""} className="input" />
              </div>
              <div className="field">
                <label htmlFor="awb">AWB / tracking number</label>
                <input id="awb" name="awb" defaultValue={(o.awb as string) ?? ""} className="input" />
              </div>
              <div className="field">
                <label htmlFor="tracking_url">Tracking link</label>
                <input id="tracking_url" name="tracking_url" type="url" defaultValue={(o.tracking_url as string) ?? ""} className="input" />
              </div>
              <div className="field sm:col-span-2">
                <label htmlFor="note">Note for the timeline (optional)</label>
                <input id="note" name="note" className="input" maxLength={300} />
              </div>
              {Boolean(o.needs_attention) && (
                <label className="flex items-center gap-3 text-sm sm:col-span-2">
                  <input type="checkbox" name="resolve" className="h-5 w-5 accent-plum" /> Mark the attention flag as resolved
                </label>
              )}
              <button className="btn btn-primary justify-self-start">Save</button>
            </form>
            <form action={pushToShiprocket} className="mt-5 border-t border-mist pt-5">
              <input type="hidden" name="id" value={id} />
              <button className="btn btn-ghost min-h-10" disabled={!shiprocketConfigured()}>
                {o.shiprocket_order_id ? `In Shiprocket (#${o.shiprocket_order_id}). Send again` : "Create shipment in Shiprocket"}
              </button>
              {!shiprocketConfigured() && <p className="mt-2 text-xs text-ink-soft">Connect Shiprocket in the environment settings to create shipments from here.</p>}
            </form>
          </Card>
        </div>
        <div className="grid content-start gap-6">
          <Card title="Customer">
            <p className="font-semibold">{o.name as string}</p>
            <p className="text-sm"><a className="text-plum underline" href={`tel:+91${o.phone}`}>+91 {o.phone as string}</a></p>
            <p className="text-sm"><a className="text-plum underline" href={`mailto:${o.email}`}>{o.email as string}</a></p>
            <address className="mt-3 text-sm not-italic leading-relaxed text-ink-soft">
              {a.line1}, {a.line2}
              {a.landmark && <>, near {a.landmark}</>}
              <br />
              {a.city}, {a.state} {a.pincode}
            </address>
          </Card>
          <Card title="Timeline">
            <ol className="grid gap-3 border-l-2 border-lavender pl-4 text-sm">
              {[...events].reverse().map((e, i) => (
                <li key={i}>
                  <p className="font-semibold">{STATUS_LABEL[e.status] ?? e.status}</p>
                  {e.note && <p>{e.note}</p>}
                  <p className="text-xs text-ink-soft">{new Date(e.at).toLocaleString("en-IN")}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
