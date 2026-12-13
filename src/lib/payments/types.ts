export interface ProviderOrder { id: string; amount: number; currency: string; receipt: string; status: string }
export interface ProviderPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
}

export interface PaymentProvider {
  readonly name: "razorpay" | "mock";
  readonly keyId: string;
  createOrder(input: { amountPaise: number; currency: "INR"; receipt: string; notes: Record<string, string> }): Promise<ProviderOrder>;
  fetchOrder(providerOrderId: string): Promise<ProviderOrder & { notes?: Record<string, string> }>;
  fetchPayment(paymentId: string): Promise<ProviderPayment>;
  listOrderPayments(providerOrderId: string): Promise<ProviderPayment[]>;
  capture(paymentId: string, amountPaise: number, currency: string): Promise<ProviderPayment>;
  refund(paymentId: string, amountPaise: number, notes: Record<string, string>): Promise<{ id: string }>;
  /** URL the customer's browser is sent to (hosted page) — null when Checkout.js runs on our pay page. */
  hostedCheckoutUrl(providerOrderId: string): string | null;
}
