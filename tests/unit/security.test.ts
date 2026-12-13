import { describe, expect, it } from "vitest";
import { hmacHex, verifyCheckoutSignature, verifyWebhookSignature } from "@/lib/payments/signature";
import { _scrubForTest } from "@/lib/log";
import { currentTotp, newTotpSecret, verifyTotp } from "@/lib/auth/totp";
import { decrypt, encrypt } from "@/lib/crypto";
import { passwordProblems } from "@/lib/auth/password";

describe("payment signatures", () => {
  it("webhook signature over raw body", () => {
    const body = '{"event":"payment.captured"}';
    const sig = hmacHex("whsec", body);
    expect(verifyWebhookSignature(body, sig, "whsec")).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig, "whsec")).toBe(false);
    expect(verifyWebhookSignature(body, sig, "other")).toBe(false);
    expect(verifyWebhookSignature(body, null, "whsec")).toBe(false);
  });
  it("checkout signature = HMAC(order_id|payment_id)", () => {
    const sig = hmacHex("ks", "order_1|pay_1");
    expect(verifyCheckoutSignature("order_1", "pay_1", sig, "ks")).toBe(true);
    expect(verifyCheckoutSignature("order_2", "pay_1", sig, "ks")).toBe(false);
  });
});

describe("logs never contain personal data", () => {
  it("redacts PII keys and inline emails/phones", () => {
    const out = JSON.stringify(_scrubForTest({ email: "a@b.com", ref: "AM-1", msg: "call 9843757270 or mail x@y.in", trackingToken: "abc", nested: { phone: "1" } }));
    expect(out).not.toContain("a@b.com");
    expect(out).not.toContain("9843757270");
    expect(out).not.toContain("x@y.in");
    expect(out).not.toContain("abc");
    expect(out).toContain("AM-1");
  });
});

describe("staff MFA", () => {
  it("accepts a current code once and blocks replay", () => {
    const s = newTotpSecret();
    const step = verifyTotp(s, currentTotp(s));
    expect(step).not.toBeNull();
    expect(verifyTotp(s, currentTotp(s), step)).toBeNull();
    expect(verifyTotp(s, "000000")).toBeNull();
  });
  it("secrets encrypted at rest round-trip", () => {
    const blob = encrypt("JBSWY3DPEHPK3PXP");
    expect(blob).not.toContain("JBSWY3");
    expect(decrypt(blob)).toBe("JBSWY3DPEHPK3PXP");
  });
  it("password policy", () => {
    expect(passwordProblems("short")).toBeTruthy();
    expect(passwordProblems("ammima-password-1")).toBeTruthy();
    expect(passwordProblems("blue-tamarind-kettle-42")).toBeNull();
  });
});
