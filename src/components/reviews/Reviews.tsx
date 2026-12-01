import type { PublicReview } from "@/lib/catalog";
import Link from "next/link";

export function Stars({ value, size = 16, label }: { value: number; size?: number; label?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={label ?? `${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fillPct = Math.max(0, Math.min(1, value - i + 1)) * 100;
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
            <defs>
              <linearGradient id={`s${i}-${fillPct}`}>
                <stop offset={`${fillPct}%`} stopColor="#e5ac26" />
                <stop offset={`${fillPct}%`} stopColor="#d6cde0" />
              </linearGradient>
            </defs>
            <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8L10 1.5Z" fill={`url(#s${i}-${fillPct})`} />
          </svg>
        );
      })}
    </span>
  );
}

export function ReviewList({ reviews, showProduct = true }: { reviews: PublicReview[]; showProduct?: boolean }) {
  return (
    <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {reviews.map((r) => (
        <li key={r.id} className="flex flex-col rounded-2xl bg-white p-6 shadow-[0_18px_40px_-30px_rgba(59,41,72,0.5)]">
          <div className="flex items-center justify-between gap-3">
            <Stars value={r.rating} label={`Rated ${r.rating} out of 5`} />
            {r.verified && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-coriander">
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Verified purchase
              </span>
            )}
          </div>
          {r.title && <p className="mt-4 font-semibold">{r.title}</p>}
          <p className="mt-2 flex-1 leading-relaxed text-ink-soft">{r.body}</p>
          {r.photoId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/media/${r.photoId}`} alt={`Photo shared by ${r.name} of ${r.productName}`} loading="lazy" className="mt-4 aspect-[4/3] w-full rounded-xl object-cover" />
          )}
          <p className="mt-5 text-sm">
            <span className="font-semibold">{r.name}</span>
            {showProduct && (
              <>
                {" on "}
                <Link href={`/products/${r.productSlug}`} className="text-plum underline-offset-4 hover:underline">
                  {r.productName}
                </Link>
              </>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}
