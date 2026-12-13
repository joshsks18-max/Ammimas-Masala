import { db } from "@/lib/db";
import { formatIST } from "@/lib/hours";
import { HandleEnquiry } from "@/components/staff-ui";

const KIND = { GIFTING: "Gifts or hamper", CORPORATE: "Corporate gifting", WHOLESALE: "Wholesale quote", RESTOCK: "Tell me when it's back" } as const;

export default async function Enquiries() {
  const rows = await db.enquiry.findMany({ where: { handledAt: null }, orderBy: { createdAt: "desc" }, take: 200, include: { product: { select: { name: true } } } });
  return (
    <>
      <h1 className="text-3xl font-semibold">Enquiries</h1>
      <p className="mt-1 text-sm text-muted">Gift, corporate and wholesale quote requests, and restock requests from sold-out products. Reply by phone or email, then mark handled.</p>
      {!rows.length && <p className="mt-6 rounded-xl bg-leaf-soft p-4 text-leaf">No open enquiries.</p>}
      <ul className="mt-6 space-y-3">
        {rows.map((e) => (
          <li key={e.id} className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-sm font-semibold text-brass-deep">{KIND[e.kind]}{e.product && `: ${e.product.name}${e.variantKey ? ` (${e.variantKey})` : ""}`}</p>
            <p className="mt-1 font-semibold">{e.kind === "RESTOCK" ? "" : e.name}{e.business ? `, ${e.business}` : ""}{e.city ? `, ${e.city}` : ""}</p>
            {e.message && <p className="mt-1 whitespace-pre-wrap">{e.message}</p>}
            <p className="mt-2 text-sm">
              {e.phone && <a className="mr-4 underline" href={`tel:+91${e.phone}`}>{e.phone}</a>}
              {e.email && <a className="underline" href={`mailto:${e.email}`}>{e.email}</a>}
            </p>
            <p className="mt-1 text-xs text-muted">{formatIST(e.createdAt)}</p>
            <div className="mt-2"><HandleEnquiry id={e.id} /></div>
          </li>
        ))}
      </ul>
    </>
  );
}
