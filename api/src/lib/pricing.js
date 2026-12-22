import { config } from "../config.js";

export const SHIPPING_METHODS = ["standard", "express"];

export function shippingFor(subtotal, method) {
  if (method === "express") return config.expressShipping;
  return subtotal >= config.freeShippingOver ? 0 : config.standardShipping;
}
export function computeTotals(subtotal, method) {
  const shipping = shippingFor(subtotal, method);
  const tax = 0; // add your tax provider (Stripe Tax / TaxJar) here
  return { subtotal, shipping, tax, total: subtotal + shipping + tax };
}
export const centsToDecimal = (c) => (c / 100).toFixed(2);
