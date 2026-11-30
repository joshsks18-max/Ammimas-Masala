import { z } from "zod";
import { env } from "@/lib/env";
import { handler, json, readJson } from "@/lib/http";
import { mockGatewayPay } from "@/lib/payments/mock";

export const dynamic = "force-dynamic";

const body = z.object({
  providerOrderId: z.string().regex(/^order_mock_[A-Za-z0-9_-]+$/),
  scenario: z.enum(["success", "declined", "pending"]),
  method: z.enum(["card", "upi"]),
});

/** Simulated payment gateway endpoint. Exists only in non-live modes with PAYMENT_PROVIDER=mock. */
export const POST = handler(async (req: Request) => {
  if (env.siteMode() === "live" || env.paymentProvider() !== "mock") return json({ error: "Not found" }, 404);
  const b = body.parse(await readJson(req));
  const r = await mockGatewayPay(b.providerOrderId, b.scenario, b.method);
  return json(r);
});
