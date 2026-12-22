import { config } from "../config.js";
import { centsToDecimal } from "../lib/pricing.js";

const BASE = { sandbox: "https://api-m.sandbox.paypal.com", live: "https://api-m.paypal.com" };

/** PayPal Orders v2 via plain REST (redirect flow: no browser SDK needed). `fetchImpl` is injectable for tests. */
export function createPayPalProvider({ clientId = config.paypal.clientId, clientSecret = config.paypal.clientSecret, env = config.paypal.env, fetchImpl = fetch } = {}) {
  const base = BASE[env] || BASE.sandbox;
  let cached = null;

  async function token() {
    if (cached && cached.exp > Date.now() + 30_000) return cached.value;
    const res = await fetchImpl(`${base}/v1/oauth2/token`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    if (!res.ok) throw new Error(`PayPal auth failed (${res.status})`);
    const j = await res.json();
    cached = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
    return cached.value;
  }
  const api = async (path, init = {}) => {
    const res = await fetchImpl(`${base}${path}`, {
      ...init, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...init.headers },
    });
    return { res, body: await res.json().catch(() => ({})) };
  };

  return {
    name: "paypal",
    mode: "live",
    async createCheckout(order) {
      const cur = config.currency.toUpperCase();
      const returnQs = `order=${order._id}&t=${order.accessToken}`;
      const { res, body } = await api("/v2/checkout/orders", {
        method: "POST",
        headers: { "PayPal-Request-Id": `order-${order._id}` },   // idempotency: retrying never creates a second PayPal order
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [{
            reference_id: String(order._id), custom_id: String(order._id), description: `ShopNest order ${order.number}`,
            amount: {
              currency_code: cur, value: centsToDecimal(order.totals.total),
              breakdown: { item_total: { currency_code: cur, value: centsToDecimal(order.totals.subtotal) }, shipping: { currency_code: cur, value: centsToDecimal(order.totals.shipping) } },
            },
          }],
          payment_source: { paypal: { experience_context: {
            brand_name: "ShopNest", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING",
            return_url: `${config.webUrl}/checkout/paypal/return?${returnQs}`, cancel_url: `${config.webUrl}/checkout/cancel?${returnQs}`,
          } } },
        }),
      });
      if (!res.ok) throw new Error(`PayPal create order failed (${res.status})`);
      const link = body.links?.find((l) => l.rel === "payer-action" || l.rel === "approve");
      if (!link) throw new Error("PayPal did not return an approval link");
      return { ref: body.id, redirectUrl: link.href };
    },
    /** Captures an approved PayPal order. Returns a normalised result; idempotent if already captured. */
    async capture(paypalOrderId) {
      let { res, body } = await api(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, { method: "POST", body: "{}" });
      if (!res.ok && body.details?.some((d) => d.issue === "ORDER_ALREADY_CAPTURED")) {
        ({ res, body } = await api(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`));
      }
      if (!res.ok) throw new Error(`PayPal capture failed (${res.status})`);
      const cap = body.purchase_units?.[0]?.payments?.captures?.[0];
      return {
        completed: body.status === "COMPLETED" && cap?.status === "COMPLETED",
        amount: cap ? Math.round(parseFloat(cap.amount.value) * 100) : null,
        currency: cap?.amount?.currency_code?.toLowerCase(),
        captureId: cap?.id,
      };
    },
  };
}
