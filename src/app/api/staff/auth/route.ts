import { z } from "zod";
import QRCode from "qrcode";
import { handler, json, readJson, sameOrigin } from "@/lib/http";
import { beginEnrollment, confirmEnrollment, login, logout, verifyMfa } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login"), email: z.string().max(160), password: z.string().min(1).max(200) }),
  z.object({ action: z.literal("mfa"), code: z.string().max(10) }),
  z.object({ action: z.literal("enroll-begin") }),
  z.object({ action: z.literal("enroll-confirm"), code: z.string().max(10) }),
  z.object({ action: z.literal("logout") }),
]);

export const POST = handler(async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Invalid origin" }, 403);
  const ip = clientIp(req.headers);
  const b = body.parse(await readJson(req));
  switch (b.action) {
    case "login": {
      const rl = await rateLimit("login", `${ip}|${b.email.toLowerCase()}`, 8, 900);
      const rlIp = await rateLimit("login-ip", ip, 30, 900);
      if (!rl.ok || !rlIp.ok) return json({ error: "Too many sign-in attempts. Try again in 15 minutes." }, 429);
      const r = await login(b.email, b.password);
      return r.ok ? json(r) : json({ error: r.message }, 401);
    }
    case "mfa": {
      const rl = await rateLimit("mfa", ip, 10, 900);
      if (!rl.ok) return json({ error: "Too many attempts. Try again later." }, 429);
      const r = await verifyMfa(b.code);
      return r.ok ? json({ ok: true }) : json({ error: r.message }, 401);
    }
    case "enroll-begin": {
      const r = await beginEnrollment();
      if (!r.ok) return json({ error: r.message }, 401);
      return json({ secret: r.secret, qr: await QRCode.toDataURL(r.url, { margin: 1, width: 220 }) });
    }
    case "enroll-confirm": {
      const rl = await rateLimit("mfa", ip, 10, 900);
      if (!rl.ok) return json({ error: "Too many attempts. Try again later." }, 429);
      const r = await confirmEnrollment(b.code);
      return r.ok ? json({ ok: true }) : json({ error: r.message }, 401);
    }
    case "logout": await logout(); return json({ ok: true });
  }
});
