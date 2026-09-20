import crypto from "node:crypto";
import type { CheckoutRequest, CheckoutResult, PaymentProvider } from "./payment-provider";

function paypalBaseUrl() { return process.env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com"; }

async function paypalAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) throw new Error("PayPal is not configured yet");
  const response = await fetch(`${paypalBaseUrl()}/v1/oauth2/token`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
  if (!response.ok) throw new Error(`PayPal authentication failed: ${response.status}`);
  const json = await response.json() as { access_token?: string };
  if (!json.access_token) throw new Error("PayPal returned no access token");
  return json.access_token;
}

export async function createPayPalOrder(request: CheckoutRequest) {
  const token = await paypalAccessToken();
  const paypalSource: Record<string, unknown> = { experience_context: { user_action: "PAY_NOW", return_url: request.successUrl, cancel_url: request.cancelUrl, shipping_preference: "NO_SHIPPING" } };
  if (process.env.PAYPAL_VAULT_ENABLED === "true" && request.savePaymentMethod && request.customerId) paypalSource.attributes = { customer: { merchant_customer_id: String(request.customerId) }, vault: { store_in_vault: "ON_SUCCESS", usage_type: process.env.PAYPAL_VAULT_USAGE_TYPE ?? "MERCHANT" } };
  const response = await fetch(`${paypalBaseUrl()}/v2/checkout/orders`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "PayPal-Request-Id": crypto.randomUUID() }, body: JSON.stringify({ intent: "CAPTURE", purchase_units: [{ reference_id: `product-${request.productId}`, custom_id: `${request.customerId ?? ""}:${request.productId}`, description: request.title, amount: { currency_code: request.currency, value: (request.amountCents / 100).toFixed(2) } }], payment_source: { paypal: paypalSource } }) });
  if (!response.ok) throw new Error(`PayPal order creation failed: ${response.status}`);
  const json = await response.json() as { id?: string; links?: Array<{ rel: string; href: string }> };
  const approveUrl = json.links?.find((link) => link.rel === "payer-action" || link.rel === "approve")?.href;
  if (!json.id || !approveUrl) throw new Error("PayPal returned no approval URL");
  return { id: json.id, approveUrl };
}

export async function capturePayPalOrder(orderId: string) {
  const token = await paypalAccessToken();
  const response = await fetch(`${paypalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "PayPal-Request-Id": crypto.randomUUID() } });
  if (!response.ok) throw new Error(`PayPal capture failed: ${response.status}`);
  return response.json() as Promise<{ id?: string; status?: string; payment_source?: { paypal?: { attributes?: { vault?: { id?: string } } }; card?: { attributes?: { vault?: { id?: string } } } }; purchase_units?: Array<{ reference_id?: string; custom_id?: string; payments?: { captures?: Array<{ id?: string; status?: string }> } }> }>;
}

export async function verifyPayPalWebhook(rawBody: string, headers: { transmissionId?: string; transmissionTime?: string; certUrl?: string; authAlgo?: string; transmissionSig?: string }) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId || !headers.transmissionId || !headers.transmissionTime || !headers.certUrl || !headers.authAlgo || !headers.transmissionSig) return false;
  const token = await paypalAccessToken();
  const response = await fetch(`${paypalBaseUrl()}/v1/notifications/verify-webhook-signature`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ auth_algo: headers.authAlgo, cert_url: headers.certUrl, transmission_id: headers.transmissionId, transmission_sig: headers.transmissionSig, transmission_time: headers.transmissionTime, webhook_id: webhookId, webhook_event: JSON.parse(rawBody) }) });
  if (!response.ok) return false;
  const json = await response.json() as { verification_status?: string };
  return json.verification_status === "SUCCESS";
}

export class PayPalProvider implements PaymentProvider {
  readonly name = "paypal";
  async createCheckout(request: CheckoutRequest): Promise<CheckoutResult> { const order = await createPayPalOrder(request); return { provider: this.name, checkoutUrl: order.approveUrl, externalId: order.id }; }
  verifyWebhook() { return false; }
}

export function paypalConfig() { return { provider: "paypal", environment: process.env.PAYPAL_ENV ?? "sandbox", configured: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET), clientId: process.env.PAYPAL_CLIENT_ID ?? null, cardFieldsAvailable: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CARD_FIELDS_ENABLED === "true"), vaultAvailable: Boolean(process.env.PAYPAL_VAULT_ENABLED === "true") }; }
