import "server-only";
import { q } from "./db";
import { DEFAULT_SETTINGS } from "./schema";
import type { OfferConfig } from "./pricing";

export type Settings = {
  offer: OfferConfig;
  shipping: { flatFeePaise: number; freeAbovePaise: number | null; pickupPincode: string };
  payments: { codEnabled: boolean; codMaxPaise: number | null };
  announcement: string;
  whatsappEnabled: boolean;
  instagramPosts: string[];
  compliance: { fssai: string; gstin: string; manufacturer: string; manufacturerAddress: string; customerCareNote: string };
  policies: Record<string, string>;
  content: { aboutIntro: string; storyBody: string };
};

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: unknown }>("SELECT key, value FROM settings");
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    const def = DEFAULT_SETTINGS[r.key];
    out[r.key] =
      def && typeof def === "object" && !Array.isArray(def) && r.value && typeof r.value === "object"
        ? { ...(def as object), ...(r.value as object) }
        : r.value;
  }
  return out as Settings;
}

export async function setSetting(key: keyof Settings, value: unknown) {
  await q(
    "INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [key, JSON.stringify(value)],
  );
}
