# Asset register

| Asset | File(s) | Source | Licence / rights | Status |
|---|---|---|---|---|
| Hero, product and story photographs | `public/images/*.jpg` (hero, hero-portrait, ghee, chilli-powder, curry-masala, turmeric, ginger-garlic-paste, green-paste, kitchen, range, og-default) | Cropped and optimised from the four images embedded in the owner's previous site, ammimas-masala.netlify.app | Supplied by the owner via their own site. They look AI-generated/stock-styled; **the owner must confirm they own or licensed them for commercial use** | ⚠️ Confirm rights. Replace with real photos of Ammima's jars before launch (see below) |
| 3D preview model | `src/components/three-scene.ts` | Generated procedurally in code for this project (brass bowl lathe, conical powder heap, wooden board, chillies, canvas-noise textures) | Original work — owned by the business | Clearly labelled on screen as "Preview model — a computer-generated stand-in, not a scan of our product" |
| 3D library | `three@0.187.0` | npm | MIT | Loaded only when "View in 3D" is pressed |
| Headline font | Fraunces (variable) — `src/app/fonts/fraunces-*.woff2` | Fontsource / Google Fonts (Undercase Type) | SIL Open Font License 1.1 (`src/app/fonts/LICENSE-Fraunces.txt`) | Self-hosted |
| Body / menu font | Hind 400 & 600 — `src/app/fonts/hind-*.woff2` | Fontsource / Google Fonts (Indian Type Foundry) | SIL OFL 1.1 (`src/app/fonts/LICENSE-Hind.txt`) | Self-hosted |
| Logo mark & favicon | `src/components/Brand.tsx`, `src/app/icon.svg` | Drawn for this project (brass bowl of chilli powder, ghee-gold rim) | Original work | Owner may replace with their own logo |
| Icons | Inline SVG paths in components | Drawn for this project | Original work | — |
| Payment method names | "RuPay", "UPI", "Visa", "Mastercard" as plain text | — | Nominative use; no logos embedded | Use official logos only per each network's brand rules |
| Customer quote | Home page | Owner's previous site ("Verified customer review") | Owner's content | Owner to confirm permission |

## Replacements needed for launch

1. **Product photography** — one photo per product (6), shot on the real jars/pouches with the real labels: close-up, warm directional window light, brass/steel serving surface on wood, 4:3, at least 1600 × 1200 px. Plus a hero shot (landscape 4:3 ≥ 1920 px wide and a portrait 3:4 crop) featuring the three signatures. Drop files into `public/images/` with the same names.
2. **Real 3D model** (optional but requested) — a photogrammetry scan of the Signature Chilli Powder jar or bowl, delivered as a **glTF binary (`.glb`) ≤ 2 MB** with Draco/meshopt compression and KTX2 textures (≤ 2048 px), real-world scale in metres, origin at the base. Load it in `three-scene.ts` with `GLTFLoader` in place of the procedural meshes and remove the "preview model" label.
3. **Logo** — vector (SVG) logo if the business has one.
