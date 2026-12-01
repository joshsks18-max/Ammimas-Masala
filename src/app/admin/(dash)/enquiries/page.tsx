import { q } from "@/lib/db";
import { setEnquiryStatus } from "../../actions";
import { Card, Flash, PageHead, StatusPill } from "../ui";

export default async function Enquiries({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const rows = await q<{ id: number; name: string; email: string; phone: string | null; subject: string; message: string; status: string; created_at: string }>(
    "SELECT * FROM enquiries ORDER BY (status = 'new') DESC, created_at DESC LIMIT 300",
  );
  return (
    <>
      <PageHead title="Contact enquiries" />
      <Flash searchParams={searchParams} />
      {rows.length === 0 ? (
        <Card><p className="text-sm text-ink-soft">Messages from the contact form will appear here.</p></Card>
      ) : (
        <div className="grid gap-4">
          {rows.map((e) => (
            <Card key={e.id}>
              <div className="flex flex-wrap items-center gap-3">
                <StatusPill status={e.status} />
                <p className="font-semibold">{e.subject}</p>
                <p className="text-sm text-ink-soft">{new Date(e.created_at).toLocaleString("en-IN")}</p>
              </div>
              <p className="mt-2 text-sm">
                {e.name}, <a href={`mailto:${e.email}?subject=${encodeURIComponent(`Re: ${e.subject}`)}`} className="text-plum underline">{e.email}</a>
                {e.phone && <>, <a href={`tel:${e.phone}`} className="text-plum underline">{e.phone}</a></>}
              </p>
              <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed">{e.message}</p>
              <div className="mt-4 flex gap-2">
                {(["replied", "closed", "new"] as const).filter((s) => s !== e.status).map((s) => (
                  <form key={s} action={setEnquiryStatus}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="status" value={s} />
                    <button className="btn btn-ghost min-h-9">Mark {s}</button>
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
