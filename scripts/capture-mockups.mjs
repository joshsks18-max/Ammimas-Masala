// Renders each product's temporary 3D jar: public/mockups/<slug>.webp (transparent) and public/renders/<slug>.webp (4:5 poster).
// Usage: start `npm run dev`, then `npm run mockups`. Replace with real photography via the admin when available.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import sharp from "sharp";

// Use the project's Playwright if installed, otherwise the global one.
const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require("playwright");
} catch {
  const root = execSync("npm root -g").toString().trim();
  playwright = createRequire(`${root}/`)("playwright");
}
const { chromium } = playwright;

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SLUGS = [
  "homemade-ghee",
  "all-in-one-curry-masala",
  "organic-turmeric-powder",
  "signature-chilli-powder",
  "ginger-garlic-paste",
  "green-chilli-coriander-ginger-garlic-paste",
];

const ONLY = process.argv[2]; // optional slug to render just one product
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 1400 }, deviceScaleFactor: 1 });
for (const slug of SLUGS.filter((s) => !ONLY || s === ONLY)) {
  for (const mode of ["studio", "poster"]) {
    await page.goto(`${BASE}/dev/mockup/${slug}?mode=${mode}`, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: "html,body{background:transparent!important;margin:0}" });
    await page.waitForTimeout(mode === "poster" ? 9000 : 5000);
    const png = await page.locator("#capture").screenshot({ omitBackground: mode === "studio" });
    const out = mode === "studio" ? `public/mockups/${slug}.webp` : `public/renders/${slug}.webp`;
    await sharp(png).webp({ quality: mode === "studio" ? 82 : 84, alphaQuality: 90 }).toFile(out);
    console.log("saved", out);
  }
}
await browser.close();
