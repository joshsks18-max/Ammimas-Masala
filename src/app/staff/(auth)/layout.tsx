import type { Metadata } from "next";
export const metadata: Metadata = { title: "Staff sign-in", robots: { index: false, follow: false } };
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-ivory px-4">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-paper p-6 shadow-sm">
        <p className="font-display text-xl font-semibold">Ammima&rsquo;s <span className="text-brass-deep">Kitchen</span></p>
        {children}
      </div>
    </main>
  );
}
