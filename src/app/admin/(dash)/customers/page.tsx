import { q } from "@/lib/db";
import { formatINR } from "@/lib/pricing";
import { Card, PageHead, td, th } from "../ui";

export default async function Customers() {
  const rows = await q<{ id: number; name: string; phone: string; email: string | null; orders: number; spent: number; last: string | null }>(
    `SELECT c.id, c.name, c.phone, c.email,
       count(o.id) FILTER (WHERE o.payment_status IN ('paid','cod') AND o.status <> 'cancelled')::int AS orders,
       coalesce(sum(o.total_paise) FILTER (WHERE o.payment_status IN ('paid','cod') AND o.status <> 'cancelled'),0)::float AS spent,
       max(o.created_at) AS last
     FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id ORDER BY last DESC NULLS LAST LIMIT 500`,
  );
  const [{ subs }] = await q<{ subs: number }>("SELECT count(*)::int AS subs FROM subscribers");
  return (
    <>
      <PageHead title="Customers">
        <p className="text-sm text-ink-soft">{subs} newsletter subscribers</p>
      </PageHead>
      <Card>
        {rows.length === 0 ? (
          <p className="text-sm text-ink-soft">Customers appear here after their first checkout.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead><tr><th className={th}>Name</th><th className={th}>Mobile</th><th className={th}>Email</th><th className={th}>Orders</th><th className={th}>Spent</th><th className={th}>Last order</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-t border-mist">
                    <td className={`${td} font-semibold`}>{c.name}</td>
                    <td className={td}><a href={`tel:+91${c.phone}`} className="text-plum underline">{c.phone}</a></td>
                    <td className={td}>{c.email}</td>
                    <td className={`${td} tabular-nums`}>{c.orders}</td>
                    <td className={`${td} tabular-nums`}>{formatINR(c.spent)}</td>
                    <td className={td}>{c.last ? new Date(c.last).toLocaleDateString("en-IN") : "—"}</td>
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
