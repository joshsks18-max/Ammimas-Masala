import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap grid min-h-[60vh] place-content-center gap-4 py-24 text-center">
      <h1 className="text-6xl">This page isn&rsquo;t on the shelf</h1>
      <p className="text-ink-soft">The link may be old, or the product may have moved.</p>
      <div className="flex justify-center gap-3">
        <Link href="/products" className="btn btn-primary">
          Browse products
        </Link>
        <Link href="/" className="btn btn-ghost">
          Go home
        </Link>
      </div>
    </div>
  );
}
