import { defineConfig, devices } from "@playwright/test";
import { E2E_ENV, PORT } from "./tests/e2e/env";

/**
 * End-to-end launch journeys against a production build (`npm run build` first) with the mock gateway,
 * which mirrors Razorpay's signed-webhook contract and delivers every webhook twice.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e-results.json" }]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "staff-setup", testMatch: /staff\.setup\.ts/ },
    { name: "phone", testMatch: /journeys\.spec\.ts/, dependencies: ["staff-setup"], use: { ...devices["Pixel 7"] } },
    { name: "narrow-no-webgl", testMatch: /narrow\.spec\.ts/, dependencies: ["staff-setup"],
      use: { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
        launchOptions: { args: ["--disable-webgl", "--disable-3d-apis"] } } },
    { name: "a11y", testMatch: /a11y\.spec\.ts/, dependencies: ["staff-setup"], use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/menu`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: E2E_ENV,
  },
});
