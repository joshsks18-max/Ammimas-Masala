import { q } from "@/lib/db";
import { moderateReview } from "../../actions";
import { Card, Flash, PageHead, StatusPill } from "../ui";

export default async function Reviews({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const rows = await q<{ id: number; name: string; rating: number; title: string | null; body: string; status: string; verified: boolean; photo_id: string | null; photo_consent: boolean; product: string; created_at: string; order_id: string | null }>(
    `SELECT r.*, p.name AS product FROM reviews r JOIN products p ON p.id = r.product_id
     ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 200`,
  );
  return (
    <>
      <PageHead title="Reviews" />
      <Flash searchParams={searchParams} />
      {rows.length === 0 ? (
        <Card><p className="text-sm text-ink-soft">No reviews submitted yet. They appear here for approval before going live.</p></Card>
      ) : (
        <div className="grid gap-4">
          {rows.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center gap-3">
                <StatusPill status={r.status} />
                <p className="font-semibold">{"★".repeat(r.rating)}<span className="text-mauve">{"★".repeat(5 - r.rating)}</span></p>
                <p className="text-sm text-ink-soft">{r.name} on {r.product}, {new Date(r.created_at).toLocaleDateString("en-IN")}</p>
                {r.verified ? <span className="text-xs font-bold text-coriander">Verified purchase {r.order_id}</span> : <span className="text-xs text-ink-soft">Not verified</span>}
              </div>
              {r.title && <p className="mt-3 font-semibold">{r.title}</p>}
              <p className="mt-1 max-w-3xl text-sm leading-relaxed">{r.body}</p>
              {r.photo_id && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/media/${r.photo_id}`} alt="Customer photo" className="mt-3 h-32 rounded-lg object-cover" />
              )}
              {r.photo_id && <p className="mt-1 text-xs text-ink-soft">Photo consent: {r.photo_consent ? "given" : "not given (photo won't show)"}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {(["approved", "rejected", "pending", "delete"] as const).filter((a) => a !== r.status).map((a) => (
                  <form key={a} action={moderateReview}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="action" value={a} />
                    <button className={`btn min-h-9 ${a === "approved" ? "btn-primary" : a === "delete" ? "text-chilli underline" : "btn-ghost"}`}>
                      {a === "approved" ? "Approve" : a === "rejected" ? "Reject" : a === "pending" ? "Back to pending" : "Delete"}
                    </button>
                  </form>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
