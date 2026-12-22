import Stripe from "stripe";

import { config } from "../config.js";

/** Stripe Checkout (hosted page). The client is injectable so tests never touch the network. */
export function createStripeProvider({ secretKey = config.stripe.secretKey, client } = {}) {
  const stripe = client ?? new Stripe(secretKey);
  return {
    name: "stripe",
    mode: "live",
    async createCheckout(order) {
      const line_items = order.items.map((i) => ({
        quantity: i.qty,
        price_data: {
          currency: config.currency, unit_amount: i.unitPrice,
          product_data: { name: i.name, description: `${i.size} / ${i.color}`, metadata: { sku: i.sku } },
        },
      }));
      if (order.totals.shipping > 0) {
        line_items.push({ quantity: 1, price_data: { currency: config.currency, unit_amount: order.totals.shipping, product_data: { name: `Shipping (${order.shippingMethod})` } } });
      }
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items,
        customer_email: order.email,
        client_reference_id: String(order._id),
        metadata: { orderId: String(order._id), orderNumber: order.number },
        payment_intent_data: { metadata: { orderId: String(order._id), orderNumber: order.number } },
        success_url: `${config.webUrl}/checkout/success?order=${order._id}&t=${order.accessToken}`,
        cancel_url: `${config.webUrl}/checkout/cancel?order=${order._id}&t=${order.accessToken}`,
        expires_at: Math.floor(Date.now() / 1000) + Math.max(30, config.reservationMinutes) * 60 + 60,
      }, { idempotencyKey: `order-${order._id}` });
      return { ref: session.id, redirectUrl: session.url };
    },
    /** Verifies Stripe's signature on the RAW request body; throws if it was forged or tampered with. */
    verifyWebhook(rawBody, signature, secret = config.stripe.webhookSecret) {
      return stripe.webhooks.constructEvent(rawBody, signature, secret);
    },
  };
}
