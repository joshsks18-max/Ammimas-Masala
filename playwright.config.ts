import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// Optional: use a pre-installed Chromium instead of Playwright's download (e.g. in CI images).
export const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "reports/e2e-results.json" }]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", ...devices["Pixel 7"], launchOptions: { executablePath } },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "journeys", testMatch: /.*\.spec\.ts/, dependencies: ["setup"] },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/shop`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL!,
      APP_URL: `http://localhost:${PORT}`,
      APP_ENV: "test",
      PAYMENT_PROVIDER: "mock",
      RAZORPAY_KEY_ID: "rzp_test_e2e",
      RAZORPAY_KEY_SECRET: "e2e_key_secret",
      RAZORPAY_WEBHOOK_SECRET: "e2e_webhook_secret",
      CRON_SECRET: "e2e-cron-secret-0123456789abc",
      EMAIL_TRANSPORT: "file",
      MAIL_DIR: ".mail-e2e",
      RATE_LIMIT_DISABLED: "1",
    },
  },
});
