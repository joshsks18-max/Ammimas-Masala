// Structured logger that never writes personal data or secrets.
// Any key that looks like PII / a token is replaced before output.
const REDACT = /(email|phone|name|address|line1|line2|landmark|token|secret|password|signature|otp|card|vpa|upi|cookie|authorization)/i;

function scrub(v: unknown, depth = 0): unknown {
  if (depth > 4) return "[depth]";
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1));
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) out[k] = REDACT.test(k) ? "[redacted]" : scrub(val, depth + 1);
    return out;
  }
  if (typeof v === "string") {
    return v
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
      .replace(/(?<!\d)(\+?91[ -]?)?[6-9]\d{9}(?!\d)/g, "[phone]");
  }
  return v;
}

type Level = "info" | "warn" | "error";
function write(level: Level, msg: string, ctx?: Record<string, unknown>) {
  if (process.env.APP_ENV === "test" && level === "info") return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...(ctx ? (scrub(ctx) as object) : {}) });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

export const log = {
  info: (m: string, c?: Record<string, unknown>) => write("info", m, c),
  warn: (m: string, c?: Record<string, unknown>) => write("warn", m, c),
  error: (m: string, c?: Record<string, unknown>) => write("error", m, c),
};
export const _scrubForTest = scrub;
