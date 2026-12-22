import { config } from "../config.js";
import { createPayPalProvider } from "./paypal.js";
import { createStripeProvider } from "./stripe.js";

/** MOCK gateway: used automatically when no API keys are configured, so the entire checkout is demo-able
 *  offline. It sends the shopper to a fake "gateway" page in the web app; nothing is ever charged. */
const mockProvider = (name) => ({
  name,
  mode: "mock",
  async createCheckout(order) {
    return { ref: `mock_${name}_${order._id}`, redirectUrl: `${config.webUrl}/checkout/mock-pay?order=${order._id}&t=${order.accessToken}&provider=${name}` };
  },
});

let overrides = {};
export const __setProviders = (o = {}) => { overrides = o; };   // test hook

export function getProvider(name) {
  if (overrides[name]) return overrides[name];
  if (name === "stripe") return config.stripe.secretKey ? createStripeProvider() : mockProvider("stripe");
  if (name === "paypal") return config.paypal.clientId && config.paypal.clientSecret ? createPayPalProvider() : mockProvider("paypal");
  throw new Error(`Unknown payment provider: ${name}`);
}
export const paymentConfig = () => ({
  stripe: { mode: getProvider("stripe").mode },
  paypal: { mode: getProvider("paypal").mode },
});
