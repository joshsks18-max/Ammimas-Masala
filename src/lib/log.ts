/**
 * Structured logger that keeps personal data and secrets out of logs.
 * Pass only IDs/codes in `fields`; values that look like emails, phones or tokens are masked defensively.
 */
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const PHONE = /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g;
const LONG_TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;
const SENSITIVE_KEY = /token|secret|password|email|phone|address|signature|name|notes/i;

export function redact(v: unknown): unknown {
  if (typeof v === "string") return v.replace(EMAIL, "[email]").replace(PHONE, "[phone]").replace(LONG_TOKEN, "[token]");
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SENSITIVE_KEY.test(k) ? "[redacted]" : redact(x)]));
  }
  return v;
}
function emit(level: "info" | "warn" | "error", msg: string, fields?: Record<string, unknown>) {
  if (process.env.NODE_ENV === "test" && level === "info") return;
  const line = JSON.stringify({ level, msg, ...(fields ? (redact(fields) as object) : {}), t: new Date().toISOString() });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}
export const log = {
  info: (m: string, f?: Record<string, unknown>) => emit("info", m, f),
  warn: (m: string, f?: Record<string, unknown>) => emit("warn", m, f),
  error: (m: string, f?: Record<string, unknown>) => emit("error", m, f),
};
