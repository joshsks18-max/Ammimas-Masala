import { z } from "zod";

const schema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  PAYMENT_PROVIDER: z.enum(["razorpay", "mock"]).default("mock"),
  RAZORPAY_KEY_ID: z.string().default("rzp_test_mock_key"),
  RAZORPAY_KEY_SECRET: z.string().default("mock_key_secret_change_me"),
  RAZORPAY_WEBHOOK_SECRET: z.string().default("mock_webhook_secret_change_me"),
  RAZORPAY_API_BASE: z.string().url().default("https://api.razorpay.com/v1"),
  DATA_ENCRYPTION_KEY: z.string().default(""),
  CRON_SECRET: z.string().default(""),
  EMAIL_TRANSPORT: z.enum(["smtp", "file"]).default("file"),
  SMTP_URL: z.string().default(""),
  EMAIL_FROM: z.string().default("Ammima's Masala <orders@example.invalid>"),
  ALERT_EMAIL: z.string().default(""),
  ALERT_WEBHOOK_URL: z.string().default(""),
  MAIL_DIR: z.string().default(".mail"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("Invalid environment: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  }
  const e = parsed.data;
  if (e.APP_ENV === "production") {
    // Fail fast rather than run production with test or missing secrets.
    const problems: string[] = [];
    if (e.PAYMENT_PROVIDER !== "razorpay") problems.push("PAYMENT_PROVIDER must be razorpay");
    if (e.RAZORPAY_KEY_SECRET.startsWith("mock") || e.RAZORPAY_WEBHOOK_SECRET.startsWith("mock"))
      problems.push("Razorpay secrets are placeholders");
    if (Buffer.from(e.DATA_ENCRYPTION_KEY, "base64").length !== 32) problems.push("DATA_ENCRYPTION_KEY must be 32 bytes base64");
    if (e.CRON_SECRET.length < 24) problems.push("CRON_SECRET too short");
    if (!e.APP_URL.startsWith("https://")) problems.push("APP_URL must be https");
    if (problems.length) throw new Error("Production config invalid: " + problems.join("; "));
  }
  cached = e;
  return e;
}

export const isProd = () => env().APP_ENV === "production";
/** The mock gateway may only ever run outside production. */
export const mockGatewayEnabled = () => env().PAYMENT_PROVIDER === "mock" && env().APP_ENV !== "production";
