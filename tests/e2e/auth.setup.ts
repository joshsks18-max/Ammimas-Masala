// Signs in the owner and kitchen accounts once (including MFA enrolment) and saves sessions.
import { test as setup, expect } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

for (const [who, email, pw] of [
  ["owner", "owner@ammima.test", "dev-owner-password-1"],
  ["kitchen", "kitchen@ammima.test", "dev-kitchen-password-1"],
] as const) {
  setup(`sign in ${who} with MFA`, async ({ page }) => {
    await page.goto("/staff");
    await expect(page).toHaveURL(/\/staff\/login/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("#form-err")).toContainText("incorrect");
    await page.getByLabel("Password").fill(pw);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/staff\/mfa\/setup/);
    // Without completing MFA the dashboard is not reachable.
    await page.goto("/staff");
    await expect(page).toHaveURL(/\/staff\/mfa\/setup/);
    const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
    const code = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 }).generate();
    await page.getByLabel(/6-digit code/).fill(code);
    await page.getByRole("button", { name: /Turn on two-step/ }).click();
    await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
