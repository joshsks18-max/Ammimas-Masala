import type { MetadataRoute } from "next";
import { abs } from "@/lib/seo";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  // Staging and preview deployments are never indexed.
  if (env().APP_ENV !== "production") return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/cart", "/checkout", "/pay/", "/order/", "/staff", "/api/", "/test-gateway/"] }],
    sitemap: abs("/sitemap.xml"),
  };
}
