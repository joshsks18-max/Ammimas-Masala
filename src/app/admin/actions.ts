"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { q, tx } from "@/lib/db";
import { hashPassword, login, logout, requireAdmin, verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { saveUpload } from "@/lib/media";
import { getSettings, setSetting } from "@/lib/settings";
import { createShipment, shiprocketConfigured } from "@/lib/shiprocket";
import { CATEGORIES, ORDER_STATUSES } from "@/lib/pricing";
import type { OrderEvent, OrderItem } from "@/lib/orders";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const rupeesToPaise = (v: string) => (v === "" ? null : Math.round(Number(v) * 100));
const back = (path: string, msg: string, kind: "ok" | "error" = "ok"): never => redirect(`${path}?${kind}=${encodeURIComponent(msg)}`);

// ---------- auth ----------
export async function loginAction(_: unknown, fd: FormData) {
  const email = s(fd, "email");
  if (!(await rateLimit("admin-login", 8, 900))) return { email, error: "Too many attempts. Wait 15 minutes and try again." };
  const ok = await login(email, s(fd, "password"));
  if (!ok) return { email, error: "That email and password don't match an admin account." };
  redirect("/admin");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

// ---------- products ----------
const ProductFields = z.object({
  name: z.string().min(2).max(120),
  category: z.enum(CATEGORIES.map((c) => c.id) as [string, ...string[]]),
  short_description: z.string().max(240),
  description: z.string().max(4000),
  ingredients: z.string().max(4000),
  nutrition: z.string().max(4000),
  storage: z.string().max(2000),
  shelf_life: z.string().max(500),
  allergens: z.string().max(2000),
  sort: z.coerce.number().int().min(0).max(999),
});

export async function saveProduct(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const path = `/admin/products/${id}`;
  const parsed = ProductFields.safeParse(Object.fromEntries(["name", "category", "short_description", "description", "ingredients", "nutrition", "storage", "shelf_life", "allergens", "sort"].map((k) => [k, s(fd, k)])));
  if (!parsed.success) back(path, parsed.error!.issues[0].message, "error");
  const p = parsed.data!;
  const nul = (v: string) => (v ? v : null);
  await q(
    `UPDATE products SET name=$2, category=$3, short_description=$4, description=$5, ingredients=$6, nutrition=$7, storage=$8,
       shelf_life=$9, allergens=$10, sort=$11, active=$12, updated_at=now() WHERE id=$1`,
    [id, p.name, p.category, p.short_description, p.description, nul(p.ingredients), nul(p.nutrition), nul(p.storage), nul(p.shelf_life), nul(p.allergens), p.sort, fd.get("active") === "on"],
  );
  revalidatePath("/", "layout");
  back(path, "Product saved.");
}

export async function saveVariants(fd: FormData) {
  await requireAdmin();
  const productId = Number(fd.get("productId"));
  const returnTo = s(fd, "returnTo") || "/admin/products";
  const ids = fd.getAll("variantId").map(Number);
  try {
    await tx(async (qx) => {
      for (const id of ids) {
        const price = rupeesToPaise(s(fd, `price_${id}`));
        const mrp = rupeesToPaise(s(fd, `mrp_${id}`));
        const stock = Number(s(fd, `stock_${id}`) || 0);
        const low = Number(s(fd, `low_${id}`) || 5);
        if ((price != null && (!Number.isFinite(price) || price <= 0)) || (mrp != null && (!Number.isFinite(mrp) || mrp <= 0)))
          throw new Error("Prices must be positive numbers in rupees.");
        if (price != null && mrp != null && price > mrp) throw new Error("Selling price can't be above the MRP.");
        if (!Number.isInteger(stock) || stock < 0) throw new Error("Stock must be a whole number, 0 or more.");
        await qx(
          "UPDATE variants SET price_paise=$2, mrp_paise=$3, stock=$4, low_stock_at=$5, sku=$6, active=$7 WHERE id=$1 AND product_id=$8",
          [id, price, mrp, stock, low, s(fd, `sku_${id}`) || null, fd.get(`active_${id}`) === "on", productId],
        );
      }
    });
  } catch (e) {
    back(returnTo, (e as Error).message, "error");
  }
  revalidatePath("/", "layout");
  back(returnTo, "Prices and stock saved.");
}

export async function addVariant(fd: FormData) {
  await requireAdmin();
  const productId = Number(fd.get("productId"));
  const path = `/admin/products/${productId}`;
  const size = s(fd, "size");
  const grams = Number(s(fd, "grams"));
  if (!/^\d+(\.\d+)?(g|kg)$/.test(size) || !Number.isInteger(grams) || grams <= 0) back(path, "Enter a size like 2kg and its weight in grams.", "error");
  await q("INSERT INTO variants (product_id, size, grams) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [productId, size, grams]);
  back(path, `Pack size ${size} added. Set its price and stock.`);
}

export async function uploadProductMedia(fd: FormData) {
  await requireAdmin();
  const productId = Number(fd.get("productId"));
  const kind = s(fd, "kind") as "image" | "gallery" | "model";
  const path = `/admin/products/${productId}`;
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back(path, "Choose a file to upload.", "error");
  let id: string;
  try {
    id = await saveUpload(file as File, kind === "model" ? "model" : "image");
  } catch (e) {
    return back(path, (e as Error).message, "error");
  }
  if (kind === "image") await q("UPDATE products SET image_id=$2, updated_at=now() WHERE id=$1", [productId, id]);
  else if (kind === "model") await q("UPDATE products SET model_id=$2, updated_at=now() WHERE id=$1", [productId, id]);
  else await q("UPDATE products SET gallery = gallery || $2::jsonb, updated_at=now() WHERE id=$1", [productId, JSON.stringify([id])]);
  revalidatePath("/", "layout");
  back(path, kind === "model" ? "3D model uploaded." : "Image uploaded.");
}

export async function removeProductMedia(fd: FormData) {
  await requireAdmin();
  const productId = Number(fd.get("productId"));
  const kind = s(fd, "kind");
  const mediaId = s(fd, "mediaId");
  if (kind === "image") await q("UPDATE products SET image_id=NULL WHERE id=$1", [productId]);
  else if (kind === "model") await q("UPDATE products SET model_id=NULL WHERE id=$1", [productId]);
  else await q("UPDATE products SET gallery = gallery - $2 WHERE id=$1", [productId, mediaId]);
  revalidatePath("/", "layout");
  back(`/admin/products/${productId}`, "Removed.");
}

// ---------- orders ----------
export async function updateOrder(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, "id");
  const path = `/admin/orders/${id}`;
  const status = s(fd, "status");
  if (!ORDER_STATUSES.includes(status as (typeof ORDER_STATUSES)[number])) back(path, "Unknown status.", "error");
  const note = s(fd, "note").slice(0, 300);
  await tx(async (qx) => {
    const [o] = await qx<{ status: string; events: OrderEvent[]; items: OrderItem[]; stock_applied: boolean }>("SELECT status, events, items, stock_applied FROM orders WHERE id=$1 FOR UPDATE", [id]);
    if (!o) return;
    const events = [...o.events];
    if (status !== o.status || note) events.push({ at: new Date().toISOString(), status, note: note ? `${note} (${admin.name})` : undefined });
    let stockApplied = o.stock_applied;
    if (status === "cancelled" && o.status !== "cancelled" && o.stock_applied) {
      for (const i of o.items) await qx("UPDATE variants SET stock = stock + $2 WHERE id=$1", [i.variantId, i.qty]);
      stockApplied = false;
    }
    await qx(
      `UPDATE orders SET status=$2, courier=$3, awb=$4, tracking_url=$5, events=$6, stock_applied=$7,
         needs_attention = CASE WHEN $8 THEN NULL ELSE needs_attention END, updated_at=now() WHERE id=$1`,
      [id, status, s(fd, "courier") || null, s(fd, "awb") || null, s(fd, "tracking_url") || null, JSON.stringify(events), stockApplied, fd.get("resolve") === "on"],
    );
  });
  revalidatePath("/admin", "layout");
  back(path, status === "cancelled" ? "Order cancelled and stock returned." : "Order updated.");
}

export async function markCodCollected(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id");
  await q("UPDATE orders SET payment_status='paid', updated_at=now() WHERE id=$1 AND payment_method='cod'", [id]);
  back(`/admin/orders/${id}`, "Marked as paid.");
}

export async function pushToShiprocket(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id");
  const path = `/admin/orders/${id}`;
  if (!shiprocketConfigured()) back(path, "Shiprocket isn't connected. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD.", "error");
  const [o] = await q<Record<string, unknown>>("SELECT * FROM orders WHERE id=$1", [id]);
  if (!o) back(path, "Order not found.", "error");
  const items = o.items as OrderItem[];
  try {
    const r = await createShipment({
      orderId: id,
      createdAt: new Date(o.created_at as string),
      name: o.name as string,
      phone: o.phone as string,
      email: o.email as string,
      address: o.address as never,
      items: items.map((i) => ({ name: `${i.name} ${i.size}${i.freeGrams ? ` (+${i.freeGrams}g free)` : ""}`, sku: `${i.slug}-${i.size}`, units: i.qty, pricePaise: i.unitPaise })),
      subtotalPaise: o.subtotal_paise as number,
      discountPaise: o.discount_paise as number,
      shippingPaise: o.shipping_paise as number,
      cod: o.payment_method === "cod" && o.payment_status !== "paid",
      weightKg: items.reduce((w, i) => w + ((i.grams * i.qty + i.freeGrams) / 1000) * 1.15, 0),
    });
    await q("UPDATE orders SET shiprocket_order_id=$2, updated_at=now() WHERE id=$1", [id, String(r.order_id ?? r.shipment_id ?? "")]);
  } catch (e) {
    back(path, `Shiprocket: ${(e as Error).message}`, "error");
  }
  back(path, "Sent to Shiprocket. Assign a courier there, then add the AWB here.");
}

// ---------- coupons ----------
export async function createCoupon(fd: FormData) {
  await requireAdmin();
  const code = s(fd, "code").toUpperCase();
  const kind = s(fd, "kind");
  const value = Number(s(fd, "value"));
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) back("/admin/coupons", "Codes use 3–30 letters, numbers, - or _.", "error");
  if (!["percent", "flat"].includes(kind) || !(value > 0) || (kind === "percent" && value > 90)) back("/admin/coupons", "Enter a valid discount (percent up to 90).", "error");
  const min = rupeesToPaise(s(fd, "min")) ?? 0;
  const max = s(fd, "max_uses") ? Number(s(fd, "max_uses")) : null;
  const exp = s(fd, "expires") || null;
  try {
    await q("INSERT INTO coupons (code, kind, value, min_subtotal_paise, max_uses, expires_at) VALUES ($1,$2,$3,$4,$5,$6)", [
      code, kind, kind === "flat" ? Math.round(value * 100) : Math.round(value), min, max, exp ? `${exp}T23:59:59+05:30` : null,
    ]);
  } catch {
    back("/admin/coupons", "That code already exists.", "error");
  }
  back("/admin/coupons", `Coupon ${code} created.`);
}

export async function toggleCoupon(fd: FormData) {
  await requireAdmin();
  await q("UPDATE coupons SET active = NOT active WHERE id=$1", [Number(fd.get("id"))]);
  back("/admin/coupons", "Coupon updated.");
}

export async function deleteCoupon(fd: FormData) {
  await requireAdmin("owner");
  await q("DELETE FROM coupons WHERE id=$1", [Number(fd.get("id"))]);
  back("/admin/coupons", "Coupon deleted.");
}

// ---------- reviews & enquiries ----------
export async function moderateReview(fd: FormData) {
  await requireAdmin();
  const action = s(fd, "action");
  const id = Number(fd.get("id"));
  if (action === "delete") await q("DELETE FROM reviews WHERE id=$1", [id]);
  else if (["approved", "rejected", "pending"].includes(action)) await q("UPDATE reviews SET status=$2 WHERE id=$1", [id, action]);
  revalidatePath("/", "layout");
  back("/admin/reviews", "Review updated.");
}

export async function setEnquiryStatus(fd: FormData) {
  await requireAdmin();
  const status = s(fd, "status");
  if (!["new", "replied", "closed"].includes(status)) back("/admin/enquiries", "Unknown status.", "error");
  await q("UPDATE enquiries SET status=$2 WHERE id=$1", [Number(fd.get("id")), status]);
  back("/admin/enquiries", "Enquiry updated.");
}

// ---------- settings ----------
export async function saveSettings(fd: FormData) {
  await requireAdmin("owner");
  const section = s(fd, "section");
  const cur = await getSettings();
  const path = "/admin/settings";
  switch (section) {
    case "offer": {
      const freeGrams = Number(s(fd, "freeGrams"));
      if (!Number.isInteger(freeGrams) || freeGrams <= 0 || freeGrams > 5000) back(path, "Free quantity must be a whole number of grams.", "error");
      await setSetting("offer", { enabled: fd.get("enabled") === "on", eligibleSize: s(fd, "eligibleSize") || "1kg", freeGrams, label: s(fd, "label") || `${freeGrams}g FREE` });
      await setSetting("announcement", s(fd, "announcement") || cur.announcement);
      break;
    }
    case "shipping":
      await setSetting("shipping", {
        flatFeePaise: rupeesToPaise(s(fd, "flatFee")) ?? 0,
        freeAbovePaise: rupeesToPaise(s(fd, "freeAbove")),
        pickupPincode: /^[1-9]\d{5}$/.test(s(fd, "pickupPincode")) ? s(fd, "pickupPincode") : "",
      });
      await setSetting("payments", { codEnabled: fd.get("codEnabled") === "on", codMaxPaise: rupeesToPaise(s(fd, "codMax")) });
      break;
    case "site": {
      const posts = s(fd, "instagramPosts").split(/\s+/).filter((u) => /^https:\/\/(www\.)?instagram\.com\/(p|reel)\/[\w-]+\/?/.test(u)).slice(0, 6);
      await setSetting("instagramPosts", posts);
      await setSetting("whatsappEnabled", fd.get("whatsappEnabled") === "on");
      await setSetting("content", { aboutIntro: s(fd, "aboutIntro"), storyBody: s(fd, "storyBody") });
      break;
    }
    case "compliance":
      await setSetting("compliance", {
        fssai: s(fd, "fssai"), gstin: s(fd, "gstin"), manufacturer: s(fd, "manufacturer"), manufacturerAddress: s(fd, "manufacturerAddress"), customerCareNote: s(fd, "customerCareNote"),
      });
      break;
    case "policies": {
      const policies = { ...cur.policies };
      for (const k of Object.keys(policies)) policies[k] = String(fd.get(k) ?? "").slice(0, 30000);
      await setSetting("policies", policies);
      break;
    }
    default:
      back(path, "Unknown section.", "error");
  }
  revalidatePath("/", "layout");
  back(path, "Settings saved.");
}

export async function addAdminUser(fd: FormData) {
  await requireAdmin("owner");
  const email = s(fd, "email").toLowerCase();
  const pw = s(fd, "password");
  const role = s(fd, "role") === "owner" ? "owner" : "staff";
  if (!/^\S+@\S+\.\S+$/.test(email) || pw.length < 10) back("/admin/settings", "Enter an email and a password of 10+ characters.", "error");
  try {
    await q("INSERT INTO admin_users (email, name, password_hash, role) VALUES ($1,$2,$3,$4)", [email, s(fd, "name") || email, await hashPassword(pw), role]);
  } catch {
    back("/admin/settings", "That email already has an account.", "error");
  }
  back("/admin/settings", `${role === "owner" ? "Owner" : "Staff"} account created.`);
}

export async function changePassword(fd: FormData) {
  const admin = await requireAdmin();
  const [u] = await q<{ password_hash: string }>("SELECT password_hash FROM admin_users WHERE id=$1", [admin.id]);
  if (!(await verifyPassword(s(fd, "current"), u.password_hash))) back("/admin/settings", "Current password is wrong.", "error");
  if (s(fd, "next").length < 10) back("/admin/settings", "New password needs 10+ characters.", "error");
  await q("UPDATE admin_users SET password_hash=$2 WHERE id=$1", [admin.id, await hashPassword(s(fd, "next"))]);
  back("/admin/settings", "Password changed.");
}
