// Builds web images from the owner-supplied source photos in assets/source.
// Run: npm run assets:images
import sharp from "sharp";
import { mkdirSync } from "node:fs";

type Job = { src: string; out: string; crop?: { left: number; top: number; width: number; height: number }; width: number; height?: number };
const jobs: Job[] = [
  { src: "ghee-jar.jpg", out: "products/homemade-ghee.jpg", width: 960 },
  { src: "curry-claypot.jpg", out: "products/all-in-one-curry-masala.jpg", width: 960 },
  { src: "kitchen-range.jpg", out: "products/signature-chilli-powder.jpg", crop: { left: 150, top: 300, width: 470, height: 352 }, width: 940 },
  { src: "kitchen-range.jpg", out: "products/organic-turmeric-powder.jpg", crop: { left: 560, top: 290, width: 300, height: 225 }, width: 600 },
  { src: "fresh-pastes.jpg", out: "products/ginger-garlic-paste.jpg", crop: { left: 0, top: 120, width: 520, height: 390 }, width: 780 },
  { src: "fresh-pastes.jpg", out: "products/green-chilli-coriander-paste.jpg", crop: { left: 440, top: 140, width: 520, height: 390 }, width: 780 },
  { src: "kitchen-range.jpg", out: "og/home.jpg", crop: { left: 0, top: 24, width: 1280, height: 672 }, width: 1200, height: 630 },
  { src: "ghee-jar.jpg", out: "og/ghee.jpg", crop: { left: 0, top: 108, width: 960, height: 504 }, width: 1200, height: 630 },
];

mkdirSync("public/images/products", { recursive: true });
mkdirSync("public/images/og", { recursive: true });
for (const j of jobs) {
  let img = sharp(`assets/source/${j.src}`);
  if (j.crop) img = img.extract(j.crop);
  await img
    .resize({ width: j.width, height: j.height, fit: "cover", kernel: "lanczos3" })
    .jpeg({ quality: 82, mozjpeg: true, progressive: true })
    .toFile(`public/images/${j.out}`);
  console.log("wrote", j.out);
}
