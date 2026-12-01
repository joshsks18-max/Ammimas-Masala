import Link from "next/link";
import { q } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { razorpayConfigured } from "@/lib/razorpay";
import { shiprocketConfigured } from "@/lib/shiprocket";
import { formatINR } from "@/lib/pricing";
import { Card, PageHead, StatusPill, td, th } from "./ui";

const SALE = "payment_status IN ('paid','cod') AND status <> 'cancelled'";

export default async function Overview() {
  const [settings, [totals], daily, top, low, recent, [unpriced]] = await Promise.all([
    getSettings(),
    q<{ revenue: number; orders: number; rev30: number; orders30: number; units: number }>(
      `SELECT coalesce(sum(total_paise),0)::bigint::float AS revenue, count(*)::int AS orders,
        coalesce(sum(total_paise) FILTER (WHERE created_at > now() - interval '30 days'),0)::float AS rev30,
        (count(*) FILTER (WHERE created_at > now() - interval '30 days'))::int AS orders30,
        0 AS units
       FROM orders WHERE ${SALE}`,
    ),
    q<{ day: string; revenue: number; orders: number }>(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day,
        coalesce((SELECT sum(total_paise) FROM orders WHERE ${SALE} AND created_at::date = d::date),0)::float AS revenue,
        (SELECT count(*) FROM orders WHERE ${SALE} AND created_at::date = d::date)::int AS orders
       FROM generate_series(current_date - 29, current_date, interval '1 day') d ORDER BY d`,
    ),
    q<{ name: string; units: number; revenue: number }>(
      `SELECT i->>'name' AS name, sum((i->>'qty')::int)::int AS units, sum((i->>'linePaise')::int)::float AS revenue
       FROM orders, jsonb_array_elements(items) i WHERE ${SALE} GROUP BY 1 ORDER BY 3 DESC LIMIT 6`,
    ),
    q<{ name: string; size: string; stock: number; product_id: number }>(
      `SELECT p.name, v.size, v.stock, p.id AS product_id FROM variants v JOIN products p ON p.id = v.product_id
       WHERE v.active AND p.active AND v.stock <= v.low_stock_at ORDER BY v.stock, p.sort`,
    ),
    q<{ id: string; name: string; total_paise: number; status: string; payment_status: string; created_at: string; needs_attention: string | null }>(
      "SELECT id, name, total_paise, status, payment_status, created_at, needs_attention FROM orders ORDER BY created_at DESC LIMIT 8",
    ),
    q<{ n: number }>("SELECT count(*)::int AS n FROM variants WHERE active AND price_paise IS NULL"),
  ]);

  const max = Math.max(1, ...daily.map((d) => d.revenue));
  const aov = totals.orders ? totals.revenue / totals.orders : 0;
  const c = settings.compliance;
  const checklist = [
    { ok: unpriced.n === 0, label: `Set prices for every pack size (${unpriced.n} missing)`, href: "/admin/products" },
    { ok: low.every((l) => l.stock > 0), label: `Add stock for every pack size (${low.filter((l) => l.stock === 0).length} at zero)`, href: "/admin/products" },
    { ok: razorpayConfigured() || settings.payments.codEnabled, label: "Connect Razorpay (RAZORPAY_KEY_ID / SECRET) or enable COD", href: "/admin/settings" },
    { ok: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET) || !razorpayConfigured(), label: "Add the Razorpay webhook secret", href: "/admin/settings" },
    { ok: shiprocketConfigured() && Boolean(settings.shipping.pickupPincode), label: "Connect Shiprocket and set the pickup PIN code", href: "/admin/settings" },
    { ok: Boolean(c.fssai), label: "Add FSSAI licence or registration number", href: "/admin/settings" },
    { ok: Boolean(c.manufacturer && c.manufacturerAddress), label: "Add manufacturer name and address", href: "/admin/settings" },
    { ok: Object.values(settings.policies).every((p) => p.trim().length > 50), label: "Write all five policies", href: "/admin/settings" },
  ];
  const pending = checklist.filter((x) => !x.ok);

  return (
    <>
      <PageHead title="Overview" />
      {pending.length > 0 && (
        <Card title={`Before you go live (${pending.length} to do)`} className="mb-6 border-2 border-turmeric">
          <ul className="grid gap-2 text-sm">
            {checklist.map((x) => (
              <li key={x.label} className="flex items-center gap-3">
                <span aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-full text-xs font-bold ${x.ok ? "bg-coriander text-white" : "border-2 border-mauve"}`}>
                  {x.ok ? "✓" : ""}
                </span>
                <span className="sr-only">{x.ok ? "Done:" : "To do:"}</span>
                {x.ok ? <span className="text-ink-soft line-through">{x.label}</span> : <Link href={x.href} className="font-semibold hover:text-plum">{x.label}</Link>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Revenue, all time", formatINR(totals.revenue)],
          ["Revenue, last 30 days", formatINR(totals.rev30)],
          ["Orders, last 30 days", String(totals.orders30)],
          ["Average order value", totals.orders ? formatINR(Math.round(aov)) : "—"],
        ].map(([label, value]) => (
          <Card key={label}>
            <p className="text-sm text-ink-soft">{label}</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Revenue by day, last 30 days">
          {totals.orders30 === 0 ? (
            <p className="text-sm text-ink-soft">No sales in the last 30 days yet.</p>
          ) : (
            <svg viewBox="0 0 600 180" className="w-full" role="img" aria-label="Bar chart of daily revenue for the last 30 days">
              {daily.map((d, i) => {
                const h = (d.revenue / max) * 150;
                return (
                  <g key={d.day}>
                    <rect x={i * 20 + 2} y={160 - h} width={16} height={Math.max(h, 1)} rx={3} fill={d.revenue ? "#563d67" : "#e3d9f0"}>
                      <title>{`${d.day}: ${formatINR(d.revenue)}, ${d.orders} orders`}</title>
                    </rect>
                  </g>
                );
              })}
              <text x={0} y={176} fontSize={11} fill="#5d5266">{daily[0]?.day}</text>
              <text x={600} y={176} fontSize={11} fill="#5d5266" textAnchor="end">Today</text>
            </svg>
          )}
        </Card>
        <Card title="Low stock">
          {low.length === 0 ? (
            <p className="text-sm text-ink-soft">All pack sizes are above their alert level.</p>
          ) : (
            <ul className="grid max-h-56 gap-1.5 overflow-y-auto text-sm">
              {low.map((l) => (
                <li key={`${l.name}-${l.size}`} className="flex justify-between gap-3">
                  <Link href={`/admin/products/${l.product_id}`} className="hover:text-plum">
                    {l.name} <span className="text-ink-soft">{l.size}</span>
                  </Link>
                  <span className={`font-bold tabular-nums ${l.stock === 0 ? "text-chilli" : ""}`}>{l.stock}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Recent orders">
          {recent.length === 0 ? (
            <p className="text-sm text-ink-soft">No orders yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr><th className={th}>Order</th><th className={th}>Customer</th><th className={th}>Total</th><th className={th}>Status</th></tr>
                </thead>
                <tbody>
                  {recent.map((o) => (
                    <tr key={o.id} className="border-t border-mist">
                      <td className={td}>
                        <Link href={`/admin/orders/${o.id}`} className="font-semibold text-plum hover:underline">{o.id}</Link>
                        {o.needs_attention && <span className="ml-2 text-xs font-bold text-chilli">Needs attention</span>}
                      </td>
                      <td className={td}>{o.name}</td>
                      <td className={`${td} tabular-nums`}>{formatINR(o.total_paise)}</td>
                      <td className={`${td} flex gap-1`}><StatusPill status={o.status} /><StatusPill status={o.payment_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Best sellers">
          {top.length === 0 ? (
            <p className="text-sm text-ink-soft">Sales will show here once orders come in.</p>
          ) : (
            <ul className="grid gap-2 text-sm">
              {top.map((t) => (
                <li key={t.name} className="flex justify-between gap-3">
                  <span>{t.name}</span>
                  <span className="tabular-nums text-ink-soft">{t.units} packs, {formatINR(t.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
