import { test, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { STAFF } from "./env";
import { totpAt, currentStep } from "../../src/lib/totp";

/** First sign-in for each staff member: password → forced MFA enrolment → dashboard. Saves sessions for the journeys. */
for (const role of ["owner", "kitchen"] as const) {
  test(`${role} enrols in MFA and reaches the dashboard`, async ({ page }) => {
    await page.goto("/staff");
    await expect(page).toHaveURL(/\/staff\/login/);
    await page.getByLabel("Email").fill(STAFF[role].email);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText("Incorrect email or password");
    await page.getByLabel("Password").fill(STAFF[role].password);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Set up two-factor sign-in" })).toBeVisible();
    // Before MFA, the session cannot use staff APIs.
    expect((await page.request.get("/api/staff/orders")).status()).toBe(401);
    const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
    writeFileSync(STAFF[role].secretFile, secret);
    await page.getByLabel("6-digit code").fill("000000");
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toBeVisible();
    await page.getByLabel("6-digit code").fill(totpAt(secret, currentStep()));
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByRole("heading", { name: "Kitchen dashboard" })).toBeVisible();
    await page.context().storageState({ path: STAFF[role].state });
  });
}
