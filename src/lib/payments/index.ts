import "server-only";
import { env, assertPaymentConfigSafe } from "../env";
import { razorpay } from "./razorpay";
import { mock } from "./mock";
import type { PaymentProvider } from "./types";

export function paymentProvider(): PaymentProvider {
  assertPaymentConfigSafe();
  return env.paymentProvider() === "razorpay" ? razorpay : mock;
}
export function providerByName(name: string): PaymentProvider {
  if (name === "razorpay") return razorpay;
  if (name === "mock" && env.siteMode() !== "live") return mock;
  throw new Error(`payment provider ${name} unavailable`);
}
export type { PaymentProvider } from "./types";
