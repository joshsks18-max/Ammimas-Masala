import { env, mockGatewayEnabled } from "../env";
import { razorpay } from "./razorpay";
import { mockProvider } from "./mock";
import type { PaymentProvider } from "./types";

export function paymentProvider(): PaymentProvider {
  if (env().PAYMENT_PROVIDER === "mock") {
    if (!mockGatewayEnabled()) throw new Error("Mock gateway is disabled in production");
    return mockProvider;
  }
  return razorpay;
}
