export const SITE = {
  name: "Ammima's Masala",
  tagline: "Rooted in Tradition. Made for Every Kitchen.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  city: "Chennai, Tamil Nadu, India",
  phone: "+91 9843757270",
  phoneHref: "tel:+919843757270",
  whatsappHref: "https://wa.me/919843757270",
  email: "joshsks18@gmail.com",
  instagram: "https://www.instagram.com/ammimas_masala",
  instagramHandle: "@ammimas_masala",
};

export const POLICIES = [
  { slug: "privacy-policy", title: "Privacy Policy" },
  { slug: "terms-and-conditions", title: "Terms and Conditions" },
  { slug: "shipping-policy", title: "Shipping Policy" },
  { slug: "cancellation-policy", title: "Cancellation Policy" },
  { slug: "return-and-refund-policy", title: "Return and Refund Policy" },
] as const;

/** Each product's colour world, shared by the 3D stage, mockup renders and product pages. */
export const PRODUCT_THEME: Record<
  string,
  { fill: string; fillDeep: string; label: string; bg: string; glow: string; ingredient: string }
> = {
  "homemade-ghee": { fill: "#e9b949", fillDeep: "#c98d1c", label: "#f7e7c4", bg: "#2e1f0c", glow: "#f4c25b", ingredient: "ghee" },
  "all-in-one-curry-masala": { fill: "#8a3b16", fillDeep: "#5e2409", label: "#f3dcc0", bg: "#2a150c", glow: "#d3793a", ingredient: "masala" },
  "organic-turmeric-powder": { fill: "#e5ac26", fillDeep: "#c78a0e", label: "#fbefd2", bg: "#2c2109", glow: "#ffcf4a", ingredient: "turmeric" },
  "signature-chilli-powder": { fill: "#b02418", fillDeep: "#7b130c", label: "#fbe3d3", bg: "#2a0f0b", glow: "#e0452e", ingredient: "chilli" },
  "ginger-garlic-paste": { fill: "#d8c08c", fillDeep: "#b49a5f", label: "#f7f0de", bg: "#1f1d14", glow: "#f1deae", ingredient: "gingergarlic" },
  "green-chilli-coriander-ginger-garlic-paste": { fill: "#5d8a2c", fillDeep: "#3c6418", label: "#e5f0d4", bg: "#0f1d12", glow: "#89c24a", ingredient: "green" },
};
