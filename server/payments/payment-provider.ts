export type CheckoutRequest = { productId: number; title: string; amountCents: number; currency: string; customerEmail?: string; customerId?: number; savePaymentMethod?: boolean; successUrl: string; cancelUrl: string };
export type CheckoutResult = { provider: string; checkoutUrl: string; externalId?: string };

export interface PaymentProvider {
  readonly name: string;
  createCheckout(request: CheckoutRequest): Promise<CheckoutResult>;
  verifyWebhook(rawBody: string, signature: string | undefined): boolean;
}

export function paymentProviderConfig() {
  return { provider: process.env.PAYMENT_PROVIDER ?? "lemonsqueezy", configured: Boolean(process.env.LEMONSQUEEZY_API_KEY && process.env.LEMONSQUEEZY_STORE_ID) };
}
