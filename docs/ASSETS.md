# Assets: sources, licences and what to replace

Every visual and font shipped with the site, where it came from, and whether it can go live as is.

## Product and share images

| Published file | Built from | Source & licence | Launch status |
| --- | --- | --- | --- |
| `public/images/products/homemade-ghee.jpg`, `public/images/og/ghee.jpg` | `assets/source/ghee-jar.jpg` | Embedded in the previous site (ammimas-masala.netlify.app), supplied by the business | **Replace** |
| `public/images/products/all-in-one-curry-masala.jpg` | `assets/source/curry-claypot.jpg` | Same | **Replace** |
| `public/images/products/signature-chilli-powder.jpg`, `organic-turmeric-powder.jpg`, `public/images/og/home.jpg` | crops of `assets/source/kitchen-range.jpg` | Same | **Replace** |
| `public/images/products/ginger-garlic-paste.jpg`, `green-chilli-coriander-paste.jpg` | crops of `assets/source/fresh-pastes.jpg` | Same | **Replace** |

**Why replace:** these four images came from the old website, where they were embedded as data, with
no photographer credit or licence. They look **AI-generated or illustrative** rather than photos of
Ammima's actual jars (generic labels, idealised lighting). Showing a food product with an image that
isn't the real product can mislead customers and can fall foul of FSSAI labelling and advertising rules
and Razorpay's website review. The owner should confirm who made them and whether the business may use
them commercially, and ideally replace them with real photos.

Each product's image credit is stored in the database (`Product.imageCredit`) and currently says
"Owner-supplied image from the previous Ammima's Masala website (illustrative; replace with real product
photography before launch)".

**How to replace:** shoot each product in daylight (phone camera is fine, 4:3, at least 1600 px wide),
drop the files into `assets/source/` with the same names (or edit the job list in
`scripts/optimize-images.ts`), run `npm run assets:images`, and commit. Next.js then serves AVIF/WebP at
the right size automatically. Update each product's alt text in the seed or database to describe the new
photo.

## 3D model — preview asset

| File | `public/models/ghee-jar.glb` (186 KB, glTF 2.0 binary) |
| --- | --- |
| What it is | A **preview** jar of ghee with a lid and label on a wooden board |
| Made by | `scripts/build-jar-model.ts` — geometry and textures generated procedurally by code written for this project. No third-party models, textures or scans. |
| Licence | Original work for Ammima's Masala; no attribution needed. |
| How it is labelled on the site | The 3D viewer says **"Preview model — not a scan of the real jar."** |
| Launch status | **Replace** before launch (or keep, with the label, if the owner is happy with it). |

**Replacement:** photograph the real ghee jar from ~60 angles and build a photogrammetry model (Polycam,
RealityScan or Luma on a phone produce a textured GLB), or commission a 3D artist. Target: one mesh,
≤ 30k triangles, one 1024² base-colour texture (WebP/JPEG inside the GLB), ≤ 1.5 MB, origin at the base
centre, Y-up, real-world scale in metres. Save it as `public/models/ghee-jar.glb`; no code changes are
needed. If the file is larger, update `MODEL_KB` in `src/components/view-in-3d.tsx` so the download-size
note stays accurate. Remove the "Preview model" sentence from the same file once it's the real jar.

## Fonts

| Font | Files | Licence |
| --- | --- | --- |
| Cormorant (variable, Latin + Latin Extended for ₹) — display | `public/fonts/cormorant-*.woff2` | SIL Open Font License 1.1 (`public/fonts/LICENSE-cormorant.txt`) |
| DM Sans (variable, Latin + Latin Extended) — interface | `public/fonts/dm-sans-*.woff2` | SIL Open Font License 1.1 (`public/fonts/LICENSE-dm-sans.txt`) |

Self-hosted from the Fontsource packages (no Google Fonts request).

## Drawn placeholders (Dec 2026)

| File | What it is | Replace with |
| --- | --- | --- |
| `src/components/breakfast-plate.tsx` | Original SVG drawing of idli, ghee and podi on a banana leaf, used in the hero until the breakfast photograph arrives | The approved breakfast photograph: set `brandAssets.breakfastPhoto` in `src/lib/brand.ts`, including hotspot positions |
| `public/images/products/curry-leaf-idli-podi.jpg` (from `assets/source/curry-leaf-idli-podi.svg`) | Drawn podi heap | Photo of the real podi pack and label |

## Icon and logo

`public/icon.svg` is a simple placeholder mark made for this project. **The business logo from
Instagram was not used** because no source file was available. Supply the logo as SVG (or a 512 px PNG)
to replace the icon and to add to the header.

## Libraries with visual output

three.js (MIT) renders the 3D model. No icon fonts, stock photos or third-party illustrations are used.
