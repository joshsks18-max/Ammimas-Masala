// Shared by client and server. The server is always the source of truth for totals.

export type OfferConfig = {
  enabled: boolean;
  eligibleSize: string;
  freeGrams: number;
  label: string;
};

export const CATEGORIES = [
  { id: "ghee", label: "Ghee" },
  { id: "masala-blends", label: "Masala Blends" },
  { id: "spice-powders", label: "Spice Powders" },
  { id: "cooking-pastes", label: "Cooking Pastes" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const PACK_SIZES = ["250g", "500g", "1kg"] as const;

export function freeGramsFor(size: string, qty: number, offer: OfferConfig) {
  if (!offer.enabled || size !== offer.eligibleSize) return 0;
  return offer.freeGrams * qty;
}

export function formatGrams(grams: number) {
  if (grams >= 1000) {
    const kg = grams / 1000;
    return `${Number.isInteger(kg) ? kg : kg.toFixed(1).replace(/\.0$/, "")}kg`;
  }
  return `${grams}g`;
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
export function formatINR(paise: number) {
  return inr.format(paise / 100);
}

export function categoryLabel(id: string) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export const PIN_RE = /^[1-9][0-9]{5}$/;
export const PHONE_RE = /^[6-9][0-9]{9}$/;

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh",
  "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal",
];

export const ORDER_STATUSES = ["awaiting_payment", "placed", "confirmed", "packed", "shipped", "delivered", "cancelled"] as const;
export const STATUS_LABEL: Record<string, string> = {
  awaiting_payment: "Awaiting payment",
  placed: "Order placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
