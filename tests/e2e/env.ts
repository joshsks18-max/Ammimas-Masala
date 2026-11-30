export const PORT = 3100;
export const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/ammimas_e2e";

/** Non-secret, test-only values for the local E2E server. */
export const E2E_ENV: Record<string, string> = {
  DATABASE_URL: E2E_DB,
  APP_URL: `http://localhost:${PORT}`,
  SITE_MODE: "staging",
  PAYMENT_PROVIDER: "mock",
  PAYMENT_WEBHOOK_SECRET: "e2e-webhook-secret",
  TRACKING_SECRET: "e2e-tracking-secret-0123456789abcdef",
  APP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  CRON_SECRET: "e2e-cron-secret",
  ENABLE_INPROCESS_SWEEP: "1",
  SWEEP_INTERVAL_MS: "4000",
  MOCK_WEBHOOK_DELAY_MS: "1500",
  MOCK_WEBHOOK_DUPLICATES: "2",
  MOCK_PENDING_CAPTURE_MS: "9000",
  ALERT_EMAIL: "alerts@example.com",
  NEXT_TELEMETRY_DISABLED: "1",
};
export const STAFF = {
  owner: { email: "owner@ammimas.test", password: "Owner-pass-2026!", state: "test-results/.auth-owner.json", secretFile: "test-results/.totp-owner" },
  kitchen: { email: "kitchen@ammimas.test", password: "Kitchen-pass-2026!", state: "test-results/.auth-kitchen.json", secretFile: "test-results/.totp-kitchen" },
};
