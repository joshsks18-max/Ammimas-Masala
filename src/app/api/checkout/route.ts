import { NextResponse } from "next/server";
import { CheckoutError, CheckoutSchema, createOrder } from "@/lib/orders";
import { rateLimit } from "@/lib/ratelimit";

export async function POST(req: Request) {
  if (!(await rateLimit("checkout", 12, 600))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }
  const parsed = CheckoutSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
    return NextResponse.json({ error: "Check the highlighted fields.", fieldErrors }, { status: 400 });
  }
  try {
    const result = await createOrder(parsed.data);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof CheckoutError) return NextResponse.json({ error: e.message }, { status: 409 });
    console.error("checkout failed", e);
    return NextResponse.json({ error: "We couldn't place your order. Please try again." }, { status: 500 });
  }
}
