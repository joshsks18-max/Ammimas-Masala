import Link from "next/link";
import { db } from "@/lib/db";
import { formatIST } from "@/lib/hours";
import { ResolveAlert } from "@/components/staff-ui";

export default async function Alerts() {
  const alerts = await db.alert.findMany({ where: { resolvedAt: null }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <>
      <h1 className="text-3xl font-semibold">Alerts</h1>
      <p className="mt-1 text-sm text-muted">Payment-processing problems, paid orders waiting too long, refunds and email failures. Alerts are also emailed to the owner.</p>
      {!alerts.length && <p className="mt-6 rounded-xl bg-leaf-soft p-4 text-leaf">All clear.</p>}
      <ul className="mt-6 space-y-3">
        {alerts.map((a) => (
          <li key={a.id} className="rounded-2xl border-2 border-chilli/40 bg-paper p-4">
            <p className="text-sm font-bold text-chilli">{a.kind.replaceAll("_", " ")}</p>
            <p className="mt-1">{a.message}</p>
            <p className="mt-1 text-xs text-muted">{formatIST(a.createdAt)}{a.orderId && <> · <Link className="underline" href={`/staff/orders/${a.orderId}`}>open order</Link></>}</p>
            <div className="mt-2"><ResolveAlert id={a.id} /></div>
          </li>
        ))}
      </ul>
    </>
  );
}
