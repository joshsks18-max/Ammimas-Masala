import { NextResponse } from "next/server";
import { z } from "zod";
import { buildQuote, CartLinesSchema } from "@/lib/quote";

const Body = z.object({ lines: CartLinesSchema, couponCode: z.string().max(40).nullable().optional() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid cart." }, { status: 400 });
  return NextResponse.json(await buildQuote(parsed.data));
}
