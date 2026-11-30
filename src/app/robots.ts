import type { MetadataRoute } from "next";
import { absolute, isStaging } from "@/lib/site";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  // Staging is never indexed. Private pages are also noindex + access-controlled; robots is only a hint.
  if (isStaging()) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/checkout", "/cart", "/track", "/staff", "/pay", "/api/"] }],
    sitemap: absolute("/sitemap.xml"),
  };
}
