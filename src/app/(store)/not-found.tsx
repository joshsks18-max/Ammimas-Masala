import Link from "next/link";
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-4xl font-semibold">Page not found</h1>
      <p className="mt-3 text-muted">This page doesn&rsquo;t exist, or the link has expired.</p>
      <Link href="/shop" className="btn btn-primary mt-6">Go to the shop</Link>
    </div>
  );
}
