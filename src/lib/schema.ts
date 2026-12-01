import type { Query } from "./db";

export const SCHEMA_SQL = /* sql */ `
CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
  id uuid PRIMARY KEY,
  mime text NOT NULL,
  filename text,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('ghee','masala-blends','spice-powders','cooking-pastes')),
  short_description text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  ingredients text,
  nutrition text,
  storage text,
  shelf_life text,
  allergens text,
  image_id uuid REFERENCES media(id) ON DELETE SET NULL,
  gallery jsonb NOT NULL DEFAULT '[]',
  model_id uuid REFERENCES media(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS variants (
  id serial PRIMARY KEY,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size text NOT NULL,
  grams integer NOT NULL,
  price_paise integer CHECK (price_paise IS NULL OR price_paise > 0),
  mrp_paise integer CHECK (mrp_paise IS NULL OR mrp_paise > 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock_at integer NOT NULL DEFAULT 5,
  sku text,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (product_id, size)
);

CREATE TABLE IF NOT EXISTS coupons (
  id serial PRIMARY KEY,
  code text UNIQUE NOT NULL,
  kind text NOT NULL CHECK (kind IN ('percent','flat')),
  value integer NOT NULL CHECK (value > 0),
  min_subtotal_paise integer NOT NULL DEFAULT 0,
  max_uses integer,
  used integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id serial PRIMARY KEY,
  phone text UNIQUE NOT NULL,
  name text NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  idempotency_key text UNIQUE NOT NULL,
  customer_id integer REFERENCES customers(id),
  name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  address jsonb NOT NULL,
  items jsonb NOT NULL,
  subtotal_paise integer NOT NULL,
  discount_paise integer NOT NULL DEFAULT 0,
  shipping_paise integer NOT NULL DEFAULT 0,
  total_paise integer NOT NULL,
  coupon_code text,
  payment_method text NOT NULL CHECK (payment_method IN ('razorpay','cod')),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','failed','cod','refunded')),
  razorpay_order_id text UNIQUE,
  razorpay_payment_id text,
  status text NOT NULL DEFAULT 'awaiting_payment' CHECK (status IN ('awaiting_payment','placed','confirmed','packed','shipped','delivered','cancelled')),
  stock_applied boolean NOT NULL DEFAULT false,
  needs_attention text,
  courier text,
  awb text,
  tracking_url text,
  shiprocket_order_id text,
  events jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);

CREATE TABLE IF NOT EXISTS reviews (
  id serial PRIMARY KEY,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name text NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text,
  body text NOT NULL,
  photo_id uuid REFERENCES media(id) ON DELETE SET NULL,
  photo_consent boolean NOT NULL DEFAULT false,
  order_id text,
  verified boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS enquiries (
  id serial PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','replied','closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscribers (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_users (
  id serial PRIMARY KEY,
  email text UNIQUE NOT NULL,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('owner','staff')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL
);

-- Row Level Security with no policies: the app connects as the table owner (which bypasses RLS),
-- while Supabase's public anon/authenticated roles and REST API get no access to any row.
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE media ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
`;

const PRODUCTS = [
  {
    slug: "homemade-ghee",
    name: "Ammima's Homemade Ghee",
    category: "ghee",
    short: "Slow-simmered ghee with a nutty aroma for rice, rotis and sweets.",
    long: "Made the slow way, simmered until the aroma turns nutty and the colour goes deep gold. Spoon it over hot rice and paruppu, brush it on rotis or use it for tempering and sweets.",
  },
  {
    slug: "all-in-one-curry-masala",
    name: "All-in-One Curry Masala (Gravy)",
    category: "masala-blends",
    short: "One blend for everyday gravies: kuzhambu, kurma and curries.",
    long: "A ready blend for the gravies you cook every week. Add it to sautéed onions and tomatoes, simmer, and the base of your kuzhambu, kurma or curry is done.",
  },
  {
    slug: "organic-turmeric-powder",
    name: "Organic Turmeric Powder",
    category: "spice-powders",
    short: "Bright, earthy turmeric for dals, rasam, curries and pickles.",
    long: "Fine, bright turmeric powder for daily cooking: a pinch in dal, rasam, sambar, poriyal and pickles brings colour and an earthy warmth.",
  },
  {
    slug: "signature-chilli-powder",
    name: "Signature Chilli Powder",
    category: "spice-powders",
    short: "Vivid red chilli powder for colour and heat in every dish.",
    long: "Ground from dried red chillies for a deep colour and a steady heat. Use it in curries, fry masalas, marinades and chutneys.",
  },
  {
    slug: "ginger-garlic-paste",
    name: "Ginger Garlic Paste",
    category: "cooking-pastes",
    short: "Fresh-tasting ginger garlic paste that saves the grinding.",
    long: "Ginger and garlic, ground to a smooth paste so it's ready when the oil is hot. A spoonful goes into biryani, curries, marinades and stir-fries.",
  },
  {
    slug: "green-chilli-coriander-ginger-garlic-paste",
    name: "Green Chilli Coriander Ginger Garlic Paste",
    category: "cooking-pastes",
    short: "Green chilli, coriander, ginger and garlic in one bright paste.",
    long: "Green chillies, coriander leaves, ginger and garlic ground together into one fresh green paste for green curries, pulao, chutneys and marinades.",
  },
] as const;

const SIZES = [
  { size: "250g", grams: 250 },
  { size: "500g", grams: 500 },
  { size: "1kg", grams: 1000 },
];

export const DEFAULT_SETTINGS: Record<string, unknown> = {
  offer: { enabled: true, eligibleSize: "1kg", freeGrams: 200, label: "200g FREE" },
  shipping: { flatFeePaise: 0, freeAbovePaise: null, pickupPincode: "" },
  payments: { codEnabled: false, codMaxPaise: null },
  announcement: "Buy 1kg & Get 200g FREE | Delivering Across India",
  whatsappEnabled: true,
  instagramPosts: [],
  compliance: {
    fssai: "",
    gstin: "",
    manufacturer: "",
    manufacturerAddress: "",
    customerCareNote: "",
  },
  policies: {
    "privacy-policy": "",
    "terms-and-conditions": "",
    "shipping-policy": "",
    "cancellation-policy": "",
    "return-and-refund-policy": "",
  },
  content: {
    aboutIntro: "",
    storyBody: "",
  },
};

export async function seed(q: Query) {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await q("INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING", [
      key,
      JSON.stringify(value),
    ]);
  }
  const [{ n }] = await q<{ n: number }>("SELECT count(*)::int AS n FROM products");
  if (n > 0) return;
  let sort = 0;
  for (const p of PRODUCTS) {
    const [row] = await q<{ id: number }>(
      `INSERT INTO products (slug, name, category, short_description, description, sort)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [p.slug, p.name, p.category, p.short, p.long, sort++],
    );
    if (!row) continue;
    for (const s of SIZES) {
      // Prices and stock are left empty on purpose: the owner sets them in the admin dashboard.
      await q(
        `INSERT INTO variants (product_id, size, grams, price_paise, stock) VALUES ($1,$2,$3,NULL,0)
         ON CONFLICT DO NOTHING`,
        [row.id, s.size, s.grams],
      );
    }
  }
}
