// Test-only: settle a pending (delayed) payment, as a bank/UPI app would minutes later.
import { NextResponse } from "next/server";
import { mockGatewayEnabled } from "@/lib/env";
import { mockSettle } from "@/lib/payments/mock";

export async function POST(req: Request) {
  if (!mockGatewayEnabled()) return new NextResponse(null, { status: 404 });
  const { paymentId, outcome } = (await req.json()) as { paymentId: string; outcome: "captured" | "failed" };
  await mockSettle(paymentId, outcome);
  return NextResponse.json({ ok: true });
}
