import { NextResponse } from "next/server";
import { z } from "zod";
import { q } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";

const Body = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(120),
  phone: z.string().trim().max(15).regex(/^(\+?91)?[6-9]\d{9}$|^$/, "Enter a 10-digit mobile number or leave it blank."),
  subject: z.string().trim().min(3, "Add a subject.").max(120),
  message: z.string().trim().min(10, "Tell us a little more (at least 10 characters).").max(3000),
  website: z.string().max(0).optional(), // honeypot: real people never fill this
  startedAt: z.number().int(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return NextResponse.json({ error: "Check the highlighted fields.", fieldErrors }, { status: 400 });
  }
  const b = parsed.data;
  // Bots submit instantly; people take a few seconds. Accept silently so bots learn nothing.
  if (Date.now() - b.startedAt < 2500) return NextResponse.json({ ok: true });
  if (!(await rateLimit("contact", 5, 3600))) {
    return NextResponse.json({ error: "You've sent several messages already. Please call or WhatsApp us instead." }, { status: 429 });
  }
  await q("INSERT INTO enquiries (name, email, phone, subject, message) VALUES ($1,$2,$3,$4,$5)", [
    b.name, b.email, b.phone || null, b.subject, b.message,
  ]);
  return NextResponse.json({ ok: true });
}
