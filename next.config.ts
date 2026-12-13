import type { NextConfig } from "next";

const razorpay = "https://checkout.razorpay.com https://api.razorpay.com https://*.razorpay.com";
const csp = [
  "default-src 'self'",
  // Next.js emits inline bootstrap scripts; Razorpay Checkout is the only third-party script.
  `script-src 'self' 'unsafe-inline' ${process.env.NODE_ENV === "development" ? "'unsafe-eval'" : ""} https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${razorpay}`,
  "font-src 'self'",
  `connect-src 'self' ${razorpay}`,
  `frame-src ${razorpay}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${razorpay}`,
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.razorpay.com\")" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const privateNoIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "private, no-store" }];

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  images: { formats: ["image/avif", "image/webp"], deviceSizes: [360, 480, 640, 750, 960, 1200], minimumCacheTTL: 86400 },
  serverExternalPackages: ["@node-rs/argon2"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/(checkout|cart|pay|order|staff|test-gateway)/:path*", headers: privateNoIndex },
      { source: "/(checkout|cart)", headers: privateNoIndex },
      { source: "/api/:path*", headers: privateNoIndex },
      { source: "/models/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default config;
