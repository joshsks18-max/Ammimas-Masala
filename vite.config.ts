import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// Netlify sets URL to the site's main address during builds (your custom domain once it's primary).
// Set SITE_URL in Netlify to override it; the fallback is only for local builds.
const siteUrl = (process.env.SITE_URL || process.env.URL || 'https://ammimas-masala.netlify.app').replace(/\/$/, '');
const pages = ['/', '/products.html', '/about.html'];

// Fills %SITE_URL% in the HTML and writes robots.txt and sitemap.xml for search engines.
const seo = (): Plugin => ({
  name: 'ammimas-seo',
  transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl),
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n` });
    const urls = pages.map((page) => `  <url><loc>${siteUrl}${page}</loc></url>`).join('\n');
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
  },
});

// Build every HTML page, not only index.html.
export default defineConfig({
  plugins: [seo()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        products: resolve(__dirname, 'products.html'),
        about: resolve(__dirname, 'about.html'),
      },
    },
  },
});
