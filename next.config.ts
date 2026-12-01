import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    // Product photos (4MB) and GLB models (15MB) are uploaded through server actions.
    serverActions: { bodySizeLimit: "16mb" },
  },
  outputFileTracingIncludes: {
    "/opengraph-image": [
      "./public/mockups/signature-chilli-powder.webp",
      "./node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff",
    ],
  },
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
