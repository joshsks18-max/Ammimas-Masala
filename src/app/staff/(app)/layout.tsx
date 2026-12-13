import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/session";
import { logoutAction } from "@/lib/auth/actions";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Kitchen dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const [alerts, contacts, enquiries] = await Promise.all([db.alert.count({ where: { resolvedAt: null } }), db.contactRequest.count({ where: { handledAt: null } }), db.enquiry.count({ where: { handledAt: null } })]);
  const link = "inline-flex min-h-11 items-center rounded-full px-3 font-medium hover:bg-ivory";
  return (
    <div className="min-h-dvh bg-ivory">
      <a href="#staff-main" className="skip-link">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2">
          <p className="font-display text-lg font-semibold">Ammima&rsquo;s <span className="text-brass-deep">Kitchen</span></p>
          <nav aria-label="Staff" className="flex flex-wrap items-center gap-1 text-sm">
            <Link className={link} href="/staff">Orders{contacts ? ` (${contacts} messages)` : ""}</Link>
            <Link className={link} href="/staff/products">Products</Link>
            <Link className={link} href="/staff/enquiries">Enquiries{enquiries ? ` (${enquiries})` : ""}</Link>
            <Link className={link} href="/staff/alerts">Alerts{alerts ? <span className="ml-1 rounded-full bg-chilli px-2 text-white">{alerts}</span> : null}</Link>
            {user.role === "OWNER" && <Link className={link} href="/staff/settings">Settings</Link>}
            <form action={logoutAction}><button className={link}>Sign out</button></form>
          </nav>
        </div>
        <p className="mx-auto max-w-6xl px-3 pb-1 text-xs text-muted">Signed in as {user.name} ({user.role === "OWNER" ? "Owner" : "Kitchen staff"})</p>
      </header>
      <main id="staff-main" className="mx-auto max-w-6xl px-3 py-4">{children}</main>
    </div>
  );
}
