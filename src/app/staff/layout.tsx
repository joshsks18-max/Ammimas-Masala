import type { Metadata } from "next";

export const metadata: Metadata = { title: "Kitchen dashboard", robots: { index: false, follow: false } };

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return <main id="main" className="staff-shell" tabIndex={-1}>{children}</main>;
}
