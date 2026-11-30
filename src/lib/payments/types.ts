export type ProviderPayment = {
  id: string;
  orderId: string;
  /** Razorpay statuses: created | authorized | captured | refunded | failed */
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  amountPaise: number;
  currency: string;
  method: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
};

export type ProviderOrder = { id: string; amountPaise: number; currency: string; receipt: string };

/** What the browser needs to open the provider's secure checkout. Contains no secrets. */
export type ClientCheckout =
  | { provider: "razorpay"; keyId: string; providerOrderId: string; amountPaise: number; currency: "INR"; name: string; description: string; prefill: { name: string; email: string; contact: string } }
  | { provider: "mock"; providerOrderId: string; checkoutUrl: string };

export interface PaymentProvider {
  readonly name: "razorpay" | "mock";
  createOrder(input: { amountPaise: number; currency: "INR"; receipt: string; notes: Record<string, string> }): Promise<ProviderOrder>;
  /** Verifies the signature returned to the browser after checkout (order_id|payment_id). */
  verifyCheckoutSignature(providerOrderId: string, paymentId: string, signature: string): boolean;
  fetchPayment(paymentId: string): Promise<ProviderPayment>;
  listOrderPayments(providerOrderId: string): Promise<ProviderPayment[]>;
  refund(paymentId: string, amountPaise: number): Promise<{ id: string; status: string }>;
}
