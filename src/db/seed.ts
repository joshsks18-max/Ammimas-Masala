/**
 * Seeds the catalogue, settings and staff accounts. Idempotent for catalogue/settings (upserts by slug/key).
 *   npm run db:seed
 * Products, descriptions and 250 g / 500 g / 1 kg prices come from the owner's existing website.
 * Add-on prices, stock counts, hours, pickup address, delivery zones and tax mode are STAGING SAMPLES.
 * Staff passwords: SEED_OWNER_PASSWORD / SEED_KITCHEN_PASSWORD, or random ones printed once.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { randomBytes, scrypt as _s } from "node:crypto";
import { promisify } from "node:util";
import { db, pool, schema } from "./index";
import { DEFAULT_SETTINGS } from "../lib/settings";
import type { Allergens } from "./schema";

const scrypt = promisify(_s) as (pw: string, salt: Buffer, len: number, o: object) => Promise<Buffer>;
async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$32768$${salt.toString("base64")}$${key.toString("base64")}`;
}
const r = (n: number) => n * 100;
const UNKNOWN: Allergens = { contains: null, mayContain: null };

const CATEGORIES = [
  { slug: "ghee", name: "Homemade Ghee", description: "Slow-cooked, golden and aromatic — the way Ammima made it.", sort: 1 },
  { slug: "masalas", name: "Masalas & Spice Powders", description: "Small-batch blends and single-spice powders, ground for colour, heat and aroma.", sort: 2 },
  { slug: "pastes", name: "Fresh Pastes", description: "Freshly ground, ready-to-cook pastes for everyday cooking.", sort: 3 },
];

type P = {
  slug: string; cat: string; name: string; tagline: string; description: string; image: string; imageAlt: string;
  ingredients: string | null; allergens: Allergens; storage: string | null; bestWith: string | null; isSignature: boolean;
  hsn: string; groups: string[]; prices: [number, number, number]; stock: [number | null, number | null, number | null];
};

const PRODUCTS: P[] = [
  {
    slug: "homemade-ghee", cat: "ghee", name: "Ammima's Homemade Ghee", tagline: "Tradition in every bite",
    description: "Rich, aromatic golden ghee prepared the traditional way — from milk to golden goodness — for pure home-cooked flavour. A ladle over steaming rice, dal or festive sweets is all it takes.",
    image: "/images/ghee.jpg", imageAlt: "A glass jar of golden homemade ghee on a wooden table beside a brass spoon",
    ingredients: "Ghee (clarified butter) made from milk.", allergens: { contains: ["Milk"], mayContain: null },
    storage: null, bestWith: "Hot rice & paruppu, chapati, pongal, festive sweets", isSignature: true, hsn: "0405",
    groups: ["gift"], prices: [265, 495, 950], stock: [30, 20, 12],
  },
  {
    slug: "all-in-one-curry-masala", cat: "masalas", name: "All-in-One Curry Masala (Gravy)", tagline: "Signature blend",
    description: "A balanced traditional gravy masala that brings deep, homemade flavour to everyday and Sunday curries — from vegetable kuzhambu to clay-pot mutton gravy.",
    image: "/images/curry-masala.jpg", imageAlt: "A brass bowl of brown curry masala powder on a rustic wooden table",
    ingredients: null, allergens: UNKNOWN, storage: null, bestWith: "Chicken & mutton gravy, kurma, vegetable curries", isSignature: true, hsn: "0910",
    groups: ["packaging", "gift"], prices: [155, 285, 540], stock: [40, 25, 15],
  },
  {
    slug: "signature-chilli-powder", cat: "masalas", name: "Signature Chilli Powder", tagline: "Whole red chillies",
    description: "Ground from whole dried red chillies for authentic colour, natural heat and homemade aroma. No added colour.",
    image: "/images/chilli-powder.jpg", imageAlt: "A brass bowl heaped with deep red chilli powder beside whole dried red chillies",
    ingredients: "Whole dried red chillies.", allergens: UNKNOWN, storage: null, bestWith: "Fish fry, chicken 65, sambar, chutneys", isSignature: true, hsn: "0904",
    groups: ["packaging", "gift"], prices: [135, 245, 460], stock: [40, 25, 3],
  },
  {
    slug: "organic-turmeric-powder", cat: "masalas", name: "Organic Turmeric Powder", tagline: "Organic & pure",
    description: "Vibrant, naturally aromatic organic turmeric powder with zero artificial colours or fillers.",
    image: "/images/turmeric.jpg", imageAlt: "A brass bowl of bright yellow turmeric powder",
    ingredients: "Organic turmeric.", allergens: UNKNOWN, storage: null, bestWith: "Everyday cooking, turmeric milk", isSignature: false, hsn: "0910",
    groups: ["packaging", "gift"], prices: [115, 205, 380], stock: [40, 25, 15],
  },
  {
    slug: "ginger-garlic-paste", cat: "pastes", name: "Ginger Garlic Paste", tagline: "Ready to use",
    description: "Freshly ground from peeled garlic cloves and fresh ginger root — pure, homemade and ready to cook.",
    image: "/images/ginger-garlic-paste.jpg", imageAlt: "An open glass jar of creamy ginger garlic paste with garlic cloves and ginger root",
    ingredients: "Garlic, ginger. (Owner to confirm whether salt or oil is added.)", allergens: UNKNOWN, storage: null, bestWith: "Biryani, gravies, marinades", isSignature: false, hsn: "2103",
    groups: [], prices: [95, 175, 320], stock: [30, 20, 10],
  },
  {
    slug: "green-chilli-coriander-paste", cat: "pastes", name: "Green Chilli Coriander Ginger Garlic Paste", tagline: "Signature paste",
    description: "Our vibrant green paste blending fresh green chillies, coriander leaves, ginger and garlic.",
    image: "/images/green-paste.jpg", imageAlt: "An open glass jar of bright green chilli coriander paste beside fresh coriander",
    ingredients: "Green chillies, coriander leaves, ginger, garlic. (Owner to confirm any other ingredients.)", allergens: UNKNOWN, storage: null, bestWith: "Green chicken curry, pulao, chutneys", isSignature: false, hsn: "2103",
    groups: [], prices: [105, 195, 360], stock: [30, 20, 10],
  },
];

const GROUPS = [
  { key: "packaging", name: "Packaging", minSelect: 1, maxSelect: 1, sort: 1, options: [
    { label: "Zip-lock pouch", pricePaise: 0, isDefault: true }, { label: "Reusable glass jar", pricePaise: r(40), isDefault: false }] },
  { key: "gift", name: "Make it a gift", minSelect: 0, maxSelect: 1, sort: 2, options: [
    { label: "Festive gift wrap with handwritten note", pricePaise: r(30), isDefault: false }] },
];

async function main() {
  await db.insert(schema.settings).values({ id: 1, data: DEFAULT_SETTINGS }).onConflictDoNothing();

  const catIds: Record<string, number> = {};
  for (const c of CATEGORIES) {
    const [row] = await db.insert(schema.categories).values(c)
      .onConflictDoUpdate({ target: schema.categories.slug, set: { name: c.name, description: c.description, sort: c.sort } }).returning();
    catIds[c.slug] = row.id;
  }
  const groupIds: Record<string, number> = {};
  for (const g of GROUPS) {
    const [row] = await db.insert(schema.modifierGroups).values({ key: g.key, name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect, sort: g.sort })
      .onConflictDoUpdate({ target: schema.modifierGroups.key, set: { name: g.name } }).returning();
    groupIds[g.key] = row.id;
    const existing = await db.select().from(schema.modifierOptions).where(eq(schema.modifierOptions.groupId, row.id));
    if (!existing.length) {
      await db.insert(schema.modifierOptions).values(g.options.map((o, i) => ({ ...o, groupId: row.id, sort: i })));
    }
  }
  for (const [i, p] of PRODUCTS.entries()) {
    const values = {
      slug: p.slug, categoryId: catIds[p.cat], name: p.name, tagline: p.tagline, description: p.description, image: p.image, imageAlt: p.imageAlt,
      ingredients: p.ingredients, allergens: p.allergens, storage: p.storage, bestWith: p.bestWith, isSignature: p.isSignature,
      hsnCode: p.hsn, taxRateBps: 500, sort: i, approval: "sample",
    };
    const [row] = await db.insert(schema.products).values(values)
      .onConflictDoUpdate({ target: schema.products.slug, set: values }).returning();
    const hasVariants = await db.select().from(schema.variants).where(eq(schema.variants.productId, row.id));
    if (!hasVariants.length) {
      const sizes = [["250 g", 250, 0], ["500 g", 500, 0], ["1 kg + 200 g free", 1000, 200]] as const;
      await db.insert(schema.variants).values(sizes.map(([label, grams, bonus], j) => ({
        productId: row.id, label, grams, bonusGrams: bonus, pricePaise: r(p.prices[j]), stock: p.stock[j], sort: j,
      })));
    }
    await db.delete(schema.productModifierGroups).where(eq(schema.productModifierGroups.productId, row.id));
    if (p.groups.length) await db.insert(schema.productModifierGroups).values(p.groups.map((g) => ({ productId: row.id, groupId: groupIds[g] })));
  }

  const staff = [
    { email: process.env.SEED_OWNER_EMAIL ?? "owner@ammimas.test", name: "Owner", role: "OWNER" as const, pw: process.env.SEED_OWNER_PASSWORD },
    { email: process.env.SEED_KITCHEN_EMAIL ?? "kitchen@ammimas.test", name: "Kitchen", role: "KITCHEN" as const, pw: process.env.SEED_KITCHEN_PASSWORD },
  ];
  for (const s of staff) {
    const exists = await db.query.staffUsers.findFirst({ where: eq(schema.staffUsers.email, s.email) });
    if (exists) continue;
    const pw = s.pw ?? randomBytes(12).toString("base64url");
    await db.insert(schema.staffUsers).values({ email: s.email, name: s.name, role: s.role, passwordHash: await hashPassword(pw) });
    console.log(`created ${s.role} ${s.email}${s.pw ? "" : ` with one-time password: ${pw}  (change via npm run staff -- set-password)`}`);
  }
  console.log("seed complete");
}

main().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
