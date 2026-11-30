import "server-only";

/** Centralised, validated server configuration. Secrets are only read here. */
function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing required environment variable ${name}`);
  return v;
}

const isProd = process.env.NODE_ENV === "production";

export const env = {
  isProd,
  appUrl: () => req("APP_URL", isProd ? undefined : "http://localhost:3000").replace(/\/$/, ""),
  siteMode: () => (process.env.SITE_MODE ?? "staging") as "staging" | "live",
  paymentProvider: () => (process.env.PAYMENT_PROVIDER ?? "mock") as "razorpay" | "mock",
  razorpayKeyId: () => req("RAZORPAY_KEY_ID"),
  razorpayKeySecret: () => req("RAZORPAY_KEY_SECRET"),
  webhookSecret: () => req("PAYMENT_WEBHOOK_SECRET", isProd ? undefined : "dev-webhook-secret-change-me"),
  trackingSecret: () => req("TRACKING_SECRET", isProd ? undefined : "dev-tracking-secret-change-me-0123456789"),
  encryptionKey: () => req("APP_ENCRYPTION_KEY", isProd ? undefined : "ZGV2LWtleS1kZXYta2V5LWRldi1rZXktZGV2LWtleSE="),
  cronSecret: () => req("CRON_SECRET", isProd ? undefined : "dev-cron-secret"),
  resendKey: () => process.env.RESEND_API_KEY ?? "",
  emailFrom: () => process.env.EMAIL_FROM ?? "Ammima's Masala <orders@example.com>",
  alertEmail: () => process.env.ALERT_EMAIL ?? "",
  alertWebhookUrl: () => process.env.ALERT_WEBHOOK_URL ?? "",
  /** test-only switch to prove email retry behaviour */
  emailFailSimulation: () => !isProd && process.env.EMAIL_SIMULATE_FAILURE === "1",
  reservationMinutes: () => Number(process.env.RESERVATION_MINUTES ?? 20),
};

/** The mock gateway can never take real orders: it is refused whenever the site is in live mode. */
export function assertPaymentConfigSafe() {
  if (env.siteMode() === "live" && env.paymentProvider() !== "razorpay") {
    throw new Error("SITE_MODE=live requires PAYMENT_PROVIDER=razorpay with live keys.");
  }
  if (env.siteMode() === "live" && env.razorpayKeyId().startsWith("rzp_test_")) {
    throw new Error("SITE_MODE=live cannot use Razorpay test keys.");
  }
}
