import crypto from "node:crypto";
import type { CheckoutRequest, CheckoutResult, PaymentProvider } from "./payment-provider";

export class LemonSqueezyProvider implements PaymentProvider {
  readonly name = "lemonsqueezy";
  async createCheckout(request: CheckoutRequest): Promise<CheckoutResult> {
    const apiKey = process.env.LEMONSQUEEZY_API_KEY;
    const storeId = process.env.LEMONSQUEEZY_STORE_ID;
    const variantId = process.env[`LEMONSQUEEZY_VARIANT_${request.productId}`];
    if (!apiKey || !storeId || !variantId) throw new Error("Lemon Squeezy is not configured yet");
    const response = await fetch("https://api.lemonsqueezy.com/v1/checkouts", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/vnd.api+json", "Content-Type": "application/vnd.api+json" }, body: JSON.stringify({ data: { type: "checkouts", attributes: { checkout_data: { custom: { productId: String(request.productId), userId: String(request.customerId ?? "") } }, product_options: { redirect_url: request.successUrl, receipt_button_text: "العودة إلى مشترياتك", receipt_link_url: request.successUrl } }, relationships: { store: { data: { type: "stores", id: String(storeId) } }, variant: { data: { type: "variants", id: String(variantId) } } } } }) });
    if (!response.ok) throw new Error(`Payment provider error: ${response.status}`);
    const json = await response.json() as { data?: { id?: string; attributes?: { urls?: { checkout?: string } } } };
    const checkoutUrl = json.data?.attributes?.urls?.checkout;
    if (!checkoutUrl) throw new Error("Payment provider returned no checkout URL");
    return { provider: this.name, checkoutUrl, externalId: json.data?.id };
  }
  verifyWebhook(rawBody: string, signature: string | undefined) {
    const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
    if (!secret || !signature) return false;
    const digest = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const expected = Buffer.from(digest, "utf8");
    const received = Buffer.from(signature, "utf8");
    return expected.length === received.length && crypto.timingSafeEqual(expected, received);
  }
}
