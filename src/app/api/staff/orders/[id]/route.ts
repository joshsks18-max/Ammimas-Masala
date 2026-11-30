import { z } from "zod";
import { handler, json, readJson, sameOrigin } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { addCustomerNote, advanceOrder, cancelAndRefund, setEstimate } from "@/lib/orders";

export const dynamic = "force-dynamic";

const STATUSES = ["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"] as const;
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("advance"), from: z.enum(STATUSES) }),
  z.object({ action: z.literal("eta"), estimatedAt: z.iso.datetime(), note: z.string().trim().max(200).optional() }),
  z.object({ action: z.literal("note"), message: z.string().trim().min(2).max(400) }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3).max(200) }),
]);

export const POST = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  if (!sameOrigin(req)) return json({ error: "Invalid origin" }, 403);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "Not found" }, 404);
  const b = body.parse(await readJson(req));
  // Cancelling & refunding is OWNER-only; everything else is open to kitchen staff.
  const s = await requireStaff(b.action === "cancel" ? ["OWNER"] : ["OWNER", "KITCHEN"]);
  const actor = { id: s.user.id, name: s.user.name, role: s.user.role };
  const r = b.action === "advance" ? await advanceOrder(id, b.from, actor)
    : b.action === "eta" ? await setEstimate(id, new Date(b.estimatedAt), b.note, actor)
    : b.action === "note" ? await addCustomerNote(id, b.message, actor)
    : await cancelAndRefund(id, b.reason, actor);
  return r.ok ? json({ ok: true }) : json({ error: r.message }, 409);
});
