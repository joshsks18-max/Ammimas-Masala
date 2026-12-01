import { q } from "@/lib/db";
import { formatINR } from "@/lib/pricing";
import { createCoupon, deleteCoupon, toggleCoupon } from "../../actions";
import { Card, Flash, PageHead, td, th } from "../ui";

export default async function Coupons({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const rows = await q<{ id: number; code: string; kind: string; value: number; min_subtotal_paise: number; max_uses: number | null; used: number; expires_at: string | null; active: boolean }>(
    "SELECT * FROM coupons ORDER BY created_at DESC",
  );
  return (
    <>
      <PageHead title="Coupons" />
      <Flash searchParams={searchParams} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Card>
          {rows.length === 0 ? (
            <p className="text-sm text-ink-soft">No coupons yet. Create one to offer a discount at checkout.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <thead><tr><th className={th}>Code</th><th className={th}>Discount</th><th className={th}>Min. order</th><th className={th}>Used</th><th className={th}>Expires</th><th className={th} /></tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id} className={`border-t border-mist ${c.active ? "" : "opacity-50"}`}>
                      <td className={`${td} font-bold`}>{c.code}</td>
                      <td className={td}>{c.kind === "percent" ? `${c.value}%` : formatINR(c.value)}</td>
                      <td className={td}>{c.min_subtotal_paise ? formatINR(c.min_subtotal_paise) : "—"}</td>
                      <td className={`${td} tabular-nums`}>{c.used}{c.max_uses != null ? ` / ${c.max_uses}` : ""}</td>
                      <td className={td}>{c.expires_at ? new Date(c.expires_at).toLocaleDateString("en-IN") : "Never"}</td>
                      <td className={`${td} flex gap-3`}>
                        <form action={toggleCoupon}><input type="hidden" name="id" value={c.id} /><button className="text-plum underline">{c.active ? "Pause" : "Activate"}</button></form>
                        <form action={deleteCoupon}><input type="hidden" name="id" value={c.id} /><button className="text-chilli underline">Delete</button></form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="New coupon">
          <form action={createCoupon} className="grid gap-3">
            <div className="field"><label htmlFor="code">Code</label><input id="code" name="code" className="input uppercase" required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="field">
                <label htmlFor="kind">Type</label>
                <select id="kind" name="kind" className="input"><option value="percent">Percent off</option><option value="flat">Rupees off</option></select>
              </div>
              <div className="field"><label htmlFor="value">Amount</label><input id="value" name="value" inputMode="decimal" className="input" required /></div>
            </div>
            <div className="field"><label htmlFor="min">Minimum order (₹, optional)</label><input id="min" name="min" inputMode="decimal" className="input" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="field"><label htmlFor="max_uses">Usage limit</label><input id="max_uses" name="max_uses" inputMode="numeric" className="input" /></div>
              <div className="field"><label htmlFor="expires">Expires on</label><input id="expires" name="expires" type="date" className="input" /></div>
            </div>
            <button className="btn btn-primary justify-self-start">Create coupon</button>
          </form>
        </Card>
      </div>
    </>
  );
}
