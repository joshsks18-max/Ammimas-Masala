import { z } from "zod";
import type { DayKey } from "./time";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const interval = z.tuple([hhmm, hhmm]);

export const deliveryZoneSchema = z.object({
  key: z.string(),
  label: z.string(),
  /** PIN prefixes that belong to this zone. Empty = catch-all. First matching zone wins. */
  prefixes: z.array(z.string()),
  feePaise: z.number().int().min(0),
  /** Fee waived at or above this subtotal. null = never waived. */
  freeAbovePaise: z.number().int().min(0).nullable(),
  etaDays: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
});

export const settingsSchema = z.object({
  business: z.object({
    name: z.string(),
    phone: z.string(),
    whatsapp: z.string(),
    email: z.string(),
    instagram: z.string(),
    city: z.string(),
    region: z.string(),
    fssaiLicense: z.string().nullable(),
  }),
  pickup: z.object({
    enabled: z.boolean(),
    addressLines: z.array(z.string()),
    instructions: z.string(),
    leadMinutes: z.number().int().min(0),
    slotMinutes: z.number().int().min(15),
    daysAhead: z.number().int().min(1).max(14),
  }),
  hours: z.record(z.enum(["sun", "mon", "tue", "wed", "thu", "fri", "sat"]), z.array(interval)),
  orderingPaused: z.boolean(),
  pausedMessage: z.string(),
  delivery: z.object({
    enabled: z.boolean(),
    dispatchCutoff: hhmm,
    zones: z.array(deliveryZoneSchema).min(1),
    blockedPrefixes: z.array(z.string()),
  }),
  tax: z.object({
    mode: z.enum(["inclusive", "exclusive", "none"]),
    label: z.string(),
    gstin: z.string().nullable(),
  }),
  kitchenAckMinutes: z.number().int().min(1),
  /** Which owner-supplied content has been approved for production. */
  approvals: z.object({
    prices: z.boolean(), hours: z.boolean(), allergens: z.boolean(),
    policies: z.boolean(), deliveryRules: z.boolean(), pickupAddress: z.boolean(),
  }),
});
export type Settings = z.infer<typeof settingsSchema>;
export type DeliveryZone = z.infer<typeof deliveryZoneSchema>;
export type Hours = Record<DayKey, [string, string][]>;

/**
 * STAGING SAMPLE SETTINGS. Contact details come from the owner's existing site/Instagram.
 * Hours, pickup address, delivery fees/zones and tax mode are placeholders awaiting owner approval.
 */
export const DEFAULT_SETTINGS: Settings = {
  business: {
    name: "Ammima's Masala",
    phone: "+91 98437 57270",
    whatsapp: "919843757270",
    email: "joshvaxavier19@gmail.com",
    instagram: "https://www.instagram.com/ammimas_masala/",
    city: "Chennai",
    region: "Tamil Nadu",
    fssaiLicense: null,
  },
  pickup: {
    enabled: true,
    addressLines: ["Ammima's Kitchen (home kitchen pickup)", "Exact address shared after the owner approves it", "Chennai, Tamil Nadu"],
    instructions: "Please bring your order reference. Call us when you arrive.",
    leadMinutes: 120,
    slotMinutes: 60,
    daysAhead: 4,
  },
  hours: {
    mon: [["10:00", "19:00"]], tue: [["10:00", "19:00"]], wed: [["10:00", "19:00"]],
    thu: [["10:00", "19:00"]], fri: [["10:00", "19:00"]], sat: [["10:00", "17:00"]], sun: [],
  },
  orderingPaused: false,
  pausedMessage: "We're taking a short break and will reopen soon.",
  delivery: {
    enabled: true,
    dispatchCutoff: "14:00",
    zones: [
      { key: "chennai", label: "Chennai", prefixes: ["600", "601", "602", "603"], feePaise: 0, freeAbovePaise: null, etaDays: [1, 2] },
      { key: "tamil-nadu", label: "Tamil Nadu & Puducherry", prefixes: ["60", "61", "62", "63", "64"], feePaise: 0, freeAbovePaise: null, etaDays: [2, 4] },
      { key: "remote", label: "North-East, J&K, Ladakh & Islands", prefixes: ["18", "19", "744", "78", "79", "68255"], feePaise: 15000, freeAbovePaise: 199900, etaDays: [6, 10] },
      { key: "rest-of-india", label: "Rest of India", prefixes: [], feePaise: 0, freeAbovePaise: null, etaDays: [3, 7] },
    ],
    blockedPrefixes: [],
  },
  tax: { mode: "inclusive", label: "GST", gstin: null },
  kitchenAckMinutes: 20,
  approvals: { prices: false, hours: false, allergens: false, policies: false, deliveryRules: false, pickupAddress: false },
};
