import type { Metadata, Viewport } from "next";
import "./globals.css";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(env().APP_URL),
  title: { default: "Ammima's Masala: ghee, podi, masalas and pastes from Chennai", template: "%s · Ammima's Masala" },
  description: "Ghee, curry leaf idli podi, masalas and pastes from Ammima's kitchen in Chennai, prepared after you order and delivered across India.",
  applicationName: "Ammima's Masala",
  openGraph: { siteName: "Ammima's Masala", locale: "en_IN", type: "website", images: [{ url: "/images/og/home.jpg", width: 1200, height: 630, alt: "Jars of ghee, chilli, turmeric, curry masala and green paste on a wooden kitchen table (illustrative scene)" }] },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg" },
  formatDetection: { telephone: false },
  // Only the approved production site is indexable; staging/previews are noindex.
  robots: env().APP_ENV === "production" ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#2f4a2c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <head>
        <link rel="preload" href="/fonts/cormorant-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/dm-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
