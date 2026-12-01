import "server-only";

const API = "https://apiv2.shiprocket.in/v1/external";

export function shiprocketConfigured() {
  return Boolean(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD);
}

declare global {
  // eslint-disable-next-line no-var
  var __shiprocketToken: { token: string; exp: number } | undefined;
}

async function token() {
  const cached = globalThis.__shiprocketToken;
  if (cached && cached.exp > Date.now()) return cached.token;
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: process.env.SHIPROCKET_EMAIL, password: process.env.SHIPROCKET_PASSWORD }),
    cache: "no-store",
  });
  const data = (await res.json()) as { token?: string; message?: string };
  if (!res.ok || !data.token) throw new Error(data.message || "Shiprocket login failed.");
  // Tokens are valid for 10 days; refresh after 8.
  globalThis.__shiprocketToken = { token: data.token, exp: Date.now() + 8 * 24 * 3600 * 1000 };
  return data.token;
}

async function call<T>(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}`, ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(data.message || `Shiprocket request failed (${res.status}).`);
  return data;
}

export type Serviceability =
  | { configured: false }
  | { configured: true; serviceable: boolean; etd: string | null; cod: boolean; couriers: number };

export async function checkServiceability(deliveryPin: string, pickupPin: string, weightKg: number): Promise<Serviceability> {
  if (!shiprocketConfigured() || !pickupPin) return { configured: false };
  const params = new URLSearchParams({
    pickup_postcode: pickupPin,
    delivery_postcode: deliveryPin,
    weight: String(Math.max(0.25, weightKg)),
    cod: "0",
  });
  type R = { data?: { available_courier_companies?: { etd?: string; cod?: number }[] } };
  try {
    const data = await call<R>(`/courier/serviceability/?${params}`);
    const list = data.data?.available_courier_companies ?? [];
    return {
      configured: true,
      serviceable: list.length > 0,
      etd: list[0]?.etd ?? null,
      cod: list.some((c) => c.cod === 1),
      couriers: list.length,
    };
  } catch {
    // Shiprocket answers 404 when no courier serves the PIN.
    return { configured: true, serviceable: false, etd: null, cod: false, couriers: 0 };
  }
}

export type ShipOrderInput = {
  orderId: string;
  createdAt: Date;
  name: string;
  phone: string;
  email: string;
  address: { line1: string; line2: string; landmark: string; city: string; state: string; pincode: string };
  items: { name: string; sku: string; units: number; pricePaise: number }[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  cod: boolean;
  weightKg: number;
};

export async function createShipment(o: ShipOrderInput) {
  const body = {
    order_id: o.orderId,
    order_date: o.createdAt.toISOString().slice(0, 16).replace("T", " "),
    pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION || "Primary",
    billing_customer_name: o.name,
    billing_last_name: "",
    billing_address: o.address.line1,
    billing_address_2: [o.address.line2, o.address.landmark].filter(Boolean).join(", "),
    billing_city: o.address.city,
    billing_pincode: o.address.pincode,
    billing_state: o.address.state,
    billing_country: "India",
    billing_email: o.email,
    billing_phone: o.phone,
    shipping_is_billing: true,
    order_items: o.items.map((i) => ({ name: i.name, sku: i.sku, units: i.units, selling_price: i.pricePaise / 100 })),
    payment_method: o.cod ? "COD" : "Prepaid",
    shipping_charges: o.shippingPaise / 100,
    total_discount: o.discountPaise / 100,
    sub_total: o.subtotalPaise / 100,
    length: 20,
    breadth: 15,
    height: 15,
    weight: Math.max(0.25, o.weightKg),
  };
  return call<{ order_id?: number; shipment_id?: number; status?: string }>("/orders/create/adhoc", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function trackAwb(awb: string) {
  type R = {
    tracking_data?: {
      shipment_track?: { current_status?: string; edd?: string }[];
      shipment_track_activities?: { date: string; activity: string; location: string }[];
      track_url?: string;
    };
  };
  const data = await call<R>(`/courier/track/awb/${encodeURIComponent(awb)}`);
  const t = data.tracking_data;
  return {
    status: t?.shipment_track?.[0]?.current_status ?? null,
    edd: t?.shipment_track?.[0]?.edd ?? null,
    url: t?.track_url ?? null,
    activities: (t?.shipment_track_activities ?? []).slice(0, 10),
  };
}
