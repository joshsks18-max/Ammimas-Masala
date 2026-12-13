import Link from "next/link";
import { db } from "@/lib/db";
import { formatIST } from "@/lib/hours";
import { formatINR } from "@/lib/money";
import { statusLabel } from "@/lib/orders/status";

export default async function History() {
  const orders = await db.order.findMany({ where: { status: { in: ["COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"] } }, orderBy: { updatedAt: "desc" }, take: 100 });
  return (
    <>
      <h1 className="text-3xl font-semibold">Past orders</h1>
      <table className="mt-4 w-full text-left text-sm">
        <thead><tr className="border-b border-line"><th className="py-2">Order</th><th>Status</th><th>Total</th><th>Updated</th></tr></thead>
        <tbody>{orders.map((o) => (
          <tr key={o.id} className="border-b border-line/60"><td className="py-2"><Link className="underline" href={`/staff/orders/${o.id}`}>{o.ref}</Link></td><td>{statusLabel(o.status, o.fulfillment)}</td><td>{formatINR(o.totalPaise)}</td><td>{formatIST(o.updatedAt)}</td></tr>
        ))}</tbody>
      </table>
    </>
  );
}
