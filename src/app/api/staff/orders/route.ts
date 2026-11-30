import { handler, json } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { kitchenOrders } from "@/lib/staff-data";
import { openAlerts } from "@/lib/alerts";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  const s = await requireStaff(["OWNER", "KITCHEN"]);
  const [orders, alerts] = await Promise.all([kitchenOrders(), openAlerts()]);
  return json({ orders, alerts: alerts.map((a) => ({ id: a.id, kind: a.kind, severity: a.severity, message: a.message, createdAt: a.createdAt })), role: s.user.role });
});
