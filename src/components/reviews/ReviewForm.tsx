"use client";

import { useState } from "react";

export function ReviewForm({ products, fixedProductId }: { products: { id: number; name: string }[]; fixedProductId?: number }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | { verified: boolean }>(null);

  if (done)
    return (
      <div className="rounded-2xl bg-white p-6" role="status">
        <p className="font-display text-2xl">Thank you for your review</p>
        <p className="mt-2 text-ink-soft">
          It will appear here once we&rsquo;ve checked it{done.verified ? ", marked as a verified purchase" : ""}.
        </p>
      </div>
    );

  if (!open)
    return (
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        Write a review
      </button>
    );

  return (
    <form
      className="grid max-w-2xl gap-5 rounded-2xl bg-white p-6 sm:p-8"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        setError("");
        const fd = new FormData(e.currentTarget);
        fd.set("rating", String(rating));
        const res = await fetch("/api/reviews", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        setBusy(false);
        if (res.ok) setDone({ verified: data.verified });
        else {
          setErrors(data.fieldErrors ?? {});
          setError(data.error ?? "Couldn't send your review. Try again.");
        }
      }}
    >
      <h3 className="text-3xl">Your review</h3>
      {fixedProductId ? (
        <input type="hidden" name="productId" value={fixedProductId} />
      ) : (
        <div className="field">
          <label htmlFor="rv-product">Product</label>
          <select id="rv-product" name="productId" className="input" required defaultValue="">
            <option value="" disabled>
              Choose a product
            </option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <fieldset>
        <legend className="text-sm font-semibold">Rating</legend>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded p-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-plum">
              <input type="radio" name="rating-ui" value={n} className="sr-only" checked={rating === n} onChange={() => setRating(n)} />
              <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
              <svg width="30" height="30" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8L10 1.5Z" fill={n <= rating ? "#e5ac26" : "#e3d9f0"} />
              </svg>
            </label>
          ))}
        </div>
        {errors.rating && <p className="field-error">{errors.rating}</p>}
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="rv-name">Your name</label>
          <input id="rv-name" name="name" className="input" required maxLength={60} aria-invalid={Boolean(errors.name)} />
          {errors.name && <p className="field-error">{errors.name}</p>}
        </div>
        <div className="field">
          <label htmlFor="rv-title">Headline (optional)</label>
          <input id="rv-title" name="title" className="input" maxLength={100} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="rv-body">What did you cook with it?</label>
        <textarea id="rv-body" name="body" className="input min-h-32" required maxLength={2000} aria-invalid={Boolean(errors.body)} />
        {errors.body && <p className="field-error">{errors.body}</p>}
      </div>
      <fieldset className="grid gap-3 rounded-xl bg-mist p-4">
        <legend className="px-1 text-sm font-semibold">Bought from us? Add your order to show a verified badge (optional)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="field">
            <label htmlFor="rv-order">Order ID</label>
            <input id="rv-order" name="orderId" className="input uppercase" maxLength={30} placeholder="AM241201-XXXXX" />
          </div>
          <div className="field">
            <label htmlFor="rv-phone">Mobile number used at checkout</label>
            <input id="rv-phone" name="phone" className="input" inputMode="numeric" maxLength={10} />
          </div>
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="rv-photo">Add a photo (optional)</label>
        <input id="rv-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="text-sm" aria-invalid={Boolean(errors.photo)} />
        <label className="mt-1 flex items-start gap-3 text-sm font-normal">
          <input type="checkbox" name="photoConsent" className="mt-0.5 h-5 w-5 accent-plum" />
          I took this photo and agree to Ammima&rsquo;s Masala showing it with my review.
        </label>
        {errors.photo && <p className="field-error">{errors.photo}</p>}
      </div>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {error && (
        <p className="text-sm font-medium text-chilli" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Sending…" : "Submit review"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
