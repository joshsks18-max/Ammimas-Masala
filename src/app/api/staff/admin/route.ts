import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { handler, json, readJson, sameOrigin } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { loadSettings } from "@/lib/catalog";
import { settingsSchema } from "@/lib/settings";
import { hashPassword } from "@/lib/crypto";
import { resolveAlert } from "@/lib/alerts";

export const dynamic = "force-dynamic";

/** OWNER-ONLY administration: settings, closures, staff accounts. Alert resolution is open to all staff. */
export const GET = handler(async () => {
  await requireStaff(["OWNER"]);
  const [settings, closures, staff] = await Promise.all([
    loadSettings(),
    db.select().from(schema.closures),
    db.select({ id: schema.staffUsers.id, email: schema.staffUsers.email, name: schema.staffUsers.name, role: schema.staffUsers.role, active: schema.staffUsers.active, mfaEnabled: schema.staffUsers.mfaEnabled }).from(schema.staffUsers),
  ]);
  return json({ settings, closures, staff });
});

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause"), paused: z.boolean(), message: z.string().trim().max(200).optional() }),
  z.object({ action: z.literal("settings"), settings: settingsSchema }),
  z.object({ action: z.literal("closure-add"), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().trim().min(2).max(120), blockAllOrders: z.boolean() }),
  z.object({ action: z.literal("closure-remove"), id: z.number().int() }),
  z.object({ action: z.literal("staff-add"), email: z.email(), name: z.string().trim().min(2).max(60), role: z.enum(["OWNER", "KITCHEN"]), password: z.string().min(12).max(200) }),
  z.object({ action: z.literal("staff-active"), id: z.number().int(), active: z.boolean() }),
  z.object({ action: z.literal("staff-reset-mfa"), id: z.number().int() }),
  z.object({ action: z.literal("alert-resolve"), id: z.number().int() }),
]);

export const POST = handler(async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Invalid origin" }, 403);
  const b = body.parse(await readJson(req));
  const s = await requireStaff(b.action === "alert-resolve" ? ["OWNER", "KITCHEN"] : ["OWNER"]);
  if (b.action === "alert-resolve") { await resolveAlert(b.id); return json({ ok: true }); }
  if ((b.action === "staff-active" || b.action === "staff-reset-mfa") && b.id === s.user.id) {
    return json({ error: "You can't change your own account here." }, 409);
  }
  await db.transaction(async (tx) => {
    if (b.action === "pause") {
      const cur = await loadSettings();
      await tx.update(schema.settings).set({ data: { ...cur, orderingPaused: b.paused, pausedMessage: b.message || cur.pausedMessage }, updatedAt: new Date() }).where(eq(schema.settings.id, 1));
    }
    if (b.action === "settings") await tx.update(schema.settings).set({ data: b.settings, updatedAt: new Date() }).where(eq(schema.settings.id, 1));
    if (b.action === "closure-add") await tx.insert(schema.closures).values({ day: b.day, reason: b.reason, blockAllOrders: b.blockAllOrders }).onConflictDoUpdate({ target: schema.closures.day, set: { reason: b.reason, blockAllOrders: b.blockAllOrders } });
    if (b.action === "closure-remove") await tx.delete(schema.closures).where(eq(schema.closures.id, b.id));
    if (b.action === "staff-add") await tx.insert(schema.staffUsers).values({ email: b.email.toLowerCase(), name: b.name, role: b.role, passwordHash: await hashPassword(b.password) });
    if (b.action === "staff-active") {
      await tx.update(schema.staffUsers).set({ active: b.active }).where(eq(schema.staffUsers.id, b.id));
      if (!b.active) await tx.delete(schema.sessions).where(eq(schema.sessions.userId, b.id));
    }
    if (b.action === "staff-reset-mfa") {
      await tx.update(schema.staffUsers).set({ mfaEnabled: false, totpSecretEnc: null, lastTotpStep: null }).where(eq(schema.staffUsers.id, b.id));
      await tx.delete(schema.sessions).where(eq(schema.sessions.userId, b.id));
    }
    const { password: _pw, ...safe } = b as Record<string, unknown>;
    void _pw;
    await tx.insert(schema.auditLog).values({ userId: s.user.id, action: `admin.${b.action}`, details: safe });
  });
  revalidatePath("/", "layout");
  return json({ ok: true });
});
