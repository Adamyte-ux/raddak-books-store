import { LemonSqueezyProvider } from "./lemonsqueezy-provider";
import { paymentProviderConfig } from "./payment-provider";
import { PayPalProvider, paypalConfig } from "./paypal-provider";

export function getPaymentProvider() { return process.env.PAYMENT_PROVIDER === "lemonsqueezy" ? new LemonSqueezyProvider() : new PayPalProvider(); }
export function currentPaymentConfig() { return process.env.PAYMENT_PROVIDER === "lemonsqueezy" ? paymentProviderConfig() : paypalConfig(); }
export { capturePayPalOrder, verifyPayPalWebhook } from "./paypal-provider";
export type { CheckoutRequest, CheckoutResult, PaymentProvider } from "./payment-provider";
