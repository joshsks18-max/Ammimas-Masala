import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Announcer } from "@/components/Announcer";
import { siteUrl } from "@/lib/site";

// Self-hosted (SIL OFL) fonts: preloaded, with metric-matched fallbacks to avoid layout shift on swap.
const display = localFont({
  src: [{ path: "./fonts/fraunces-latin-wght-normal.woff2", style: "normal", weight: "100 900" }],
  variable: "--nf-display", display: "swap", adjustFontFallback: "Times New Roman",
});
// Italic is only used for one accent phrase — loaded on demand, not preloaded.
const displayItalic = localFont({
  src: [{ path: "./fonts/fraunces-latin-wght-italic.woff2", style: "italic", weight: "100 900" }],
  variable: "--nf-display-italic", display: "swap", preload: false, adjustFontFallback: "Times New Roman",
});
const body = localFont({
  src: [
    { path: "./fonts/hind-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/hind-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--nf-body", display: "swap", adjustFontFallback: "Arial",
});

// Every page is rendered per request so it receives a fresh CSP nonce and live availability.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Ammima's Masala — Homemade Ghee, Curry Masala & Chilli Powder | Chennai", template: "%s | Ammima's Masala" },
  description: "Order homemade ghee, All-in-One Curry Masala and Signature Chilli Powder from Ammima's Masala, an FSSAI-certified home kitchen in Chennai. Delivery across India and pickup in Chennai.",
  applicationName: "Ammima's Masala",
  openGraph: { siteName: "Ammima's Masala", locale: "en_IN", type: "website", images: [{ url: "/images/og-default.jpg", width: 1200, height: 630, alt: "Ammima's Masala jars of ghee, chilli powder, turmeric, curry masala and green paste on a kitchen table" }] },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fbf4e8" }, { media: "(prefers-color-scheme: dark)", color: "#1a110c" }],
  width: "device-width", initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${displayItalic.variable} ${body.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
        <Announcer />
      </body>
    </html>
  );
}
