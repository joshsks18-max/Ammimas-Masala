// Renders each product's temporary 3D mockup to public/mockups/<slug>.webp.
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

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 1 });
for (const slug of SLUGS) {
  await page.goto(`${BASE}/dev/mockup/${slug}`, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "html,body{background:transparent!important}" });
  await page.waitForTimeout(5000);
  const png = await page.locator("#capture").screenshot({ omitBackground: true });
  await sharp(png).webp({ quality: 82, alphaQuality: 90 }).toFile(`public/mockups/${slug}.webp`);
  console.log("saved", slug);
}
await browser.close();
