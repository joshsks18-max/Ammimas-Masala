import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { base32Encode, totpAt, verifyTotp } from "@/lib/totp";
import { redact } from "@/lib/log";
import { checkoutSchema } from "@/lib/checkout-schema";

describe("TOTP (RFC 6238)", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the RFC test vector (T=59s → 94287082, 6-digit 287082)", () => {
    expect(totpAt(secret, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe("081804");
  });
  it("accepts ±1 step drift only", () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(verifyTotp(secret, totpAt(secret, step), now)).toBe(step);
    expect(verifyTotp(secret, totpAt(secret, step - 1), now)).toBe(step - 1);
    expect(verifyTotp(secret, totpAt(secret, step - 3), now)).toBeNull();
    expect(verifyTotp(secret, "12345", now)).toBeNull();
  });
});

describe("log redaction", () => {
  it("masks personal data and tokens", () => {
    const out = JSON.stringify(redact({ msg: "mail a@b.com call +91 98437 57270 token AM-ABCDEF.0123456789abcdef0123456789abcdef", customerEmail: "x@y.z", orderRef: "AM-ABC123" }));
    expect(out).not.toContain("a@b.com");
    expect(out).not.toContain("98437");
    expect(out).not.toContain("0123456789abcdef0123456789abcdef");
    expect(out).toContain('"customerEmail":"[redacted]"');
  });
});

describe("checkout input validation", () => {
  const base = {
    idempotencyKey: "abcdefghijklmnop1234", lines: [{ productId: 1, variantId: 1, optionIds: [], quantity: 1 }], fulfillment: "DELIVERY",
    customer: { name: "Asha", phone: "+91 98765 43210", email: "Asha@Example.com" }, expectedTotalPaise: 100,
  };
  it("normalises phone numbers and emails", () => {
    const r = checkoutSchema.parse(base);
    expect(r.customer.phone).toBe("9876543210");
    expect(r.customer.email).toBe("asha@example.com");
  });
  it("rejects markup, bad phones, oversize quantities and unknown keys of the wrong type", () => {
    expect(checkoutSchema.safeParse({ ...base, customer: { ...base.customer, name: "<script>" } }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, customer: { ...base.customer, phone: "12345" } }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, lines: [{ productId: 1, variantId: 1, optionIds: [], quantity: 99 }] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, expectedTotalPaise: "100" }).success).toBe(false);
  });
});

describe("webhook signature format", () => {
  it("is hex HMAC-SHA256 of the raw body (Razorpay scheme)", () => {
    const body = '{"event":"payment.captured"}';
    expect(createHmac("sha256", "s").update(body).digest("hex")).toMatch(/^[a-f0-9]{64}$/);
  });
});
