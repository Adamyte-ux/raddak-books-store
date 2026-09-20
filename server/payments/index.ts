import { LemonSqueezyProvider } from "./lemonsqueezy-provider";
import { paymentProviderConfig } from "./payment-provider";

export function getPaymentProvider() { return new LemonSqueezyProvider(); }
export { paymentProviderConfig };
export type { CheckoutRequest, CheckoutResult, PaymentProvider } from "./payment-provider";
