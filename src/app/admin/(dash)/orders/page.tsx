import Link from "next/link";
import { q } from "@/lib/db";
import { formatINR, ORDER_STATUSES, STATUS_LABEL } from "@/lib/pricing";
import { Card, PageHead, StatusPill, td, th } from "../ui";

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const status = ORDER_STATUSES.includes(sp.status as never) ? sp.status! : null;
  const term = sp.q?.trim() ?? "";
  const params: unknown[] = [];
  const where: string[] = [];
  if (status) where.push(`status = $${params.push(status)}`);
  if (term) where.push(`(id ILIKE $${params.push(`%${term}%`)} OR name ILIKE $${params.length} OR phone ILIKE $${params.length})`);
  const orders = await q<{ id: string; name: string; phone: string; total_paise: number; status: string; payment_status: string; payment_method: string; created_at: string; needs_attention: string | null }>(
    `SELECT id, name, phone, total_paise, status, payment_status, payment_method, created_at, needs_attention FROM orders
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC LIMIT 200`,
    params,
  );
  const tab = (s: string | null, label: string) => (
    <Link
      key={label}
      href={s ? `/admin/orders?status=${s}` : "/admin/orders"}
      aria-current={status === s ? "page" : undefined}
      className={`rounded-full px-3 py-1.5 text-sm font-semibold ${status === s ? "bg-plum text-white" : "bg-white hover:bg-lavender-soft"}`}
    >
      {label}
    </Link>
  );
  return (
    <>
      <PageHead title="Orders">
        <form className="flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <label htmlFor="oq" className="sr-only">Search orders</label>
          <input id="oq" name="q" defaultValue={term} placeholder="Order ID, name or phone" className="input min-h-10 w-64" />
          <button className="btn btn-ghost min-h-10">Search</button>
        </form>
      </PageHead>
      <nav className="mb-5 flex flex-wrap gap-2" aria-label="Filter by status">
        {tab(null, "All")}
        {ORDER_STATUSES.map((s) => tab(s, STATUS_LABEL[s]))}
      </nav>
      <Card>
        {orders.length === 0 ? (
          <p className="text-sm text-ink-soft">No orders match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead>
                <tr>
                  <th className={th}>Order</th><th className={th}>Date</th><th className={th}>Customer</th><th className={th}>Total</th><th className={th}>Payment</th><th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t border-mist">
                    <td className={td}>
                      <Link href={`/admin/orders/${o.id}`} className="font-semibold text-plum hover:underline">{o.id}</Link>
                      {o.needs_attention && <p className="text-xs font-bold text-chilli">Needs attention</p>}
                    </td>
                    <td className={td}>{new Date(o.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                    <td className={td}>{o.name}<p className="text-xs text-ink-soft">{o.phone}</p></td>
                    <td className={`${td} tabular-nums`}>{formatINR(o.total_paise)}</td>
                    <td className={td}><StatusPill status={o.payment_status} /> <span className="text-xs text-ink-soft">{o.payment_method === "cod" ? "COD" : "Online"}</span></td>
                    <td className={td}><StatusPill status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
