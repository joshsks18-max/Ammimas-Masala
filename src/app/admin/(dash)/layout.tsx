import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { q } from "@/lib/db";
import { logoutAction } from "../actions";
import { AdminNav } from "./AdminNav";

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [counts] = await q<{ orders: number; reviews: number; enquiries: number; low: number }>(
    `SELECT
      (SELECT count(*)::int FROM orders WHERE status IN ('placed','confirmed') OR needs_attention IS NOT NULL) AS orders,
      (SELECT count(*)::int FROM reviews WHERE status='pending') AS reviews,
      (SELECT count(*)::int FROM enquiries WHERE status='new') AS enquiries,
      (SELECT count(*)::int FROM variants v JOIN products p ON p.id=v.product_id WHERE v.active AND p.active AND v.stock <= v.low_stock_at) AS low`,
  );
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_1fr]">
      <aside className="border-b border-mauve/30 bg-plum-deep text-lavender-soft lg:sticky lg:top-0 lg:h-dvh lg:border-0">
        <div className="flex items-center justify-between p-5 lg:block">
          <Link href="/admin" className="font-display text-2xl font-semibold text-white">
            Ammima&rsquo;s admin
          </Link>
          <p className="text-xs text-mauve lg:mt-1">
            {admin.name} · {admin.role}
          </p>
        </div>
        <AdminNav counts={counts} owner={admin.role === "owner"} />
        <div className="hidden gap-2 p-5 lg:grid">
          <Link href="/" target="_blank" className="text-sm hover:text-white">
            View store
          </Link>
          <form action={logoutAction}>
            <button className="text-sm hover:text-white">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 p-4 sm:p-8">{children}</main>
    </div>
  );
}
