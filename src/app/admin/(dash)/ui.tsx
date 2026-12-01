export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-4xl sm:text-5xl">{title}</h1>
      {children}
    </div>
  );
}

export async function Flash({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.error === "string" ? sp.error : null;
  if (!ok && !err) return null;
  return (
    <p role={err ? "alert" : "status"} className={`mb-6 rounded-xl px-4 py-3 text-sm font-semibold ${err ? "bg-chilli/10 text-chilli" : "bg-coriander/10 text-coriander"}`}>
      {err ?? ok}
    </p>
  );
}

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white p-5 sm:p-6 ${className}`}>
      {title && <h2 className="mb-4 font-sans text-base font-bold">{title}</h2>}
      {children}
    </section>
  );
}

export const th = "px-3 py-2 text-left text-xs font-bold text-ink-soft";
export const td = "px-3 py-2.5 align-top";

export function StatusPill({ status }: { status: string }) {
  const tone: Record<string, string> = {
    awaiting_payment: "bg-mauve/20 text-ink-soft",
    placed: "bg-turmeric/25 text-earth",
    confirmed: "bg-lavender text-plum-deep",
    packed: "bg-lavender text-plum-deep",
    shipped: "bg-plum text-white",
    delivered: "bg-coriander text-white",
    cancelled: "bg-chilli/15 text-chilli",
    paid: "bg-coriander/15 text-coriander",
    cod: "bg-turmeric/25 text-earth",
    pending: "bg-mauve/20 text-ink-soft",
    failed: "bg-chilli/15 text-chilli",
    approved: "bg-coriander/15 text-coriander",
    rejected: "bg-chilli/15 text-chilli",
    new: "bg-turmeric/25 text-earth",
    replied: "bg-lavender text-plum-deep",
    closed: "bg-mauve/20 text-ink-soft",
  };
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${tone[status] ?? "bg-mist"}`}>{status.replace("_", " ")}</span>;
}
