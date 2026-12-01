import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/500-italic.css";
import "./globals.css";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: "Ammima's Masala | Homemade Masala, Ghee & Spices from Chennai",
    template: "%s | Ammima's Masala",
  },
  description:
    "Homemade masala, ghee, turmeric, chilli powder and cooking pastes from Chennai, delivered across India. Buy any 1kg pack and get 200g free.",
  keywords: [
    "homemade masala Chennai",
    "buy masala online India",
    "homemade ghee Chennai",
    "turmeric powder online",
    "chilli powder online",
    "ginger garlic paste online",
    "South Indian masala products",
    "Ammima's Masala",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    locale: "en_IN",
    url: SITE.url,
  },
  twitter: { card: "summary_large_image" },
  verification: process.env.NEXT_PUBLIC_GSC_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION } : undefined,
};

export const viewport: Viewport = {
  themeColor: "#281a12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
