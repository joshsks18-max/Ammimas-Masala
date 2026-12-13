import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth/session";
import { formatINR } from "@/lib/money";
import { PriceForm, VariantRow } from "@/components/staff-ui";

export default async function Products() {
  const user = await requireStaff();
  const products = await db.product.findMany({ orderBy: { sortOrder: "asc" }, include: { variants: { orderBy: { sortOrder: "asc" } } } });
  return (
    <>
      <h1 className="text-3xl font-semibold">Products & stock</h1>
      <p className="mt-1 text-sm text-muted">Mark a size sold out the moment you run out — customers with it in their cart are told and can keep the rest of their order.{user.role !== "OWNER" && " Prices can only be changed by the owner."}</p>
      <ul className="mt-6 space-y-4">
        {products.map((p) => (
          <li key={p.id} className="rounded-2xl border border-line bg-paper p-4">
            <h2 className="text-lg font-semibold">{p.name}</h2>
            <div className="divide-y divide-line">
              {p.variants.map((v) => (
                <div key={v.id}>
                  <VariantRow v={v} isOwner={user.role === "OWNER"} />
                  {user.role === "OWNER" ? <PriceForm id={v.id} pricePaise={v.pricePaise} /> : <p className="pb-2 text-sm text-muted">Price {formatINR(v.pricePaise)}</p>}
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
