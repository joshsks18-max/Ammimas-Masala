import type { Product } from "@/lib/catalog";
import { saveVariants } from "../../actions";
import { th, td } from "../ui";

const rupees = (p: number | null) => (p == null ? "" : String(p / 100));

export function VariantTable({ product, returnTo }: { product: Product; returnTo: string }) {
  return (
    <form action={saveVariants}>
      <input type="hidden" name="productId" value={product.id} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr>
              <th className={th}>Pack</th>
              <th className={th}>Selling price (₹)</th>
              <th className={th}>MRP (₹)</th>
              <th className={th}>Stock</th>
              <th className={th}>Alert at</th>
              <th className={th}>SKU</th>
              <th className={th}>On sale</th>
            </tr>
          </thead>
          <tbody>
            {product.variants.map((v) => (
              <tr key={v.id} className="border-t border-mist">
                <td className={`${td} font-semibold`}>
                  <input type="hidden" name="variantId" value={v.id} />
                  {v.size}
                </td>
                <td className={td}>
                  <input name={`price_${v.id}`} defaultValue={rupees(v.pricePaise)} inputMode="decimal" className="input min-h-9 w-28 py-1" aria-label={`${v.size} selling price in rupees`} placeholder="Not set" />
                </td>
                <td className={td}>
                  <input name={`mrp_${v.id}`} defaultValue={rupees(v.mrpPaise)} inputMode="decimal" className="input min-h-9 w-28 py-1" aria-label={`${v.size} MRP in rupees`} />
                </td>
                <td className={td}>
                  <input name={`stock_${v.id}`} defaultValue={v.stock} inputMode="numeric" className={`input min-h-9 w-20 py-1 ${v.stock <= v.lowStockAt ? "border-chilli" : ""}`} aria-label={`${v.size} stock`} />
                </td>
                <td className={td}>
                  <input name={`low_${v.id}`} defaultValue={v.lowStockAt} inputMode="numeric" className="input min-h-9 w-16 py-1" aria-label={`${v.size} low stock alert level`} />
                </td>
                <td className={td}>
                  <input name={`sku_${v.id}`} defaultValue={v.sku ?? ""} className="input min-h-9 w-32 py-1" aria-label={`${v.size} SKU`} />
                </td>
                <td className={td}>
                  <input type="checkbox" name={`active_${v.id}`} defaultChecked={v.active} className="h-5 w-5 accent-plum" aria-label={`${v.size} on sale`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn btn-primary mt-4 min-h-10">Save prices and stock</button>
    </form>
  );
}
