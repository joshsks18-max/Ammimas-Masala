import { NextResponse } from "next/server";
import { z } from "zod";
import { q } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(120), website: z.string().max(0).optional() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!(await rateLimit("newsletter", 5, 3600))) return NextResponse.json({ error: "Please try again later." }, { status: 429 });
  await q("INSERT INTO subscribers (email) VALUES ($1) ON CONFLICT DO NOTHING", [parsed.data.email]);
  return NextResponse.json({ ok: true });
}
