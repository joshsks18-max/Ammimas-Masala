/** Public site helpers (safe for server components; no secrets). */
export const siteUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const isStaging = () => (process.env.SITE_MODE ?? "staging") !== "live";
export const absolute = (path: string) => `${siteUrl()}${path}`;
export const dishPath = (categorySlug: string, slug: string) => `/menu/${categorySlug}/${slug}`;
