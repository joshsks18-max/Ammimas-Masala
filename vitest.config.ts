import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    globalSetup: ["tests/global-db.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000,
    env: { APP_ENV: "test", PAYMENT_PROVIDER: "mock", EMAIL_TRANSPORT: "file", MAIL_DIR: ".mail-test", APP_URL: "http://127.0.0.1:9", RAZORPAY_KEY_SECRET: "test_key_secret", RAZORPAY_WEBHOOK_SECRET: "test_webhook_secret", CRON_SECRET: "test-cron-secret-0123456789" },
  },
});
