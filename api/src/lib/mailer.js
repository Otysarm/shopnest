import nodemailer from "nodemailer";

import { config } from "../config.js";
import { Email } from "../models/Misc.js";

let transport = null;
const money = (c) => `$${(c / 100).toFixed(2)}`;

/** Never throws: an email problem must not break checkout. Every message is also saved to the outbox collection. */
export async function sendMail({ to, subject, text, html, kind, orderNumber }) {
  const doc = await Email.create({ to, subject, text, html, kind, orderNumber, delivered: false });
  if (!config.smtpUrl) return doc;   // demo mode: outbox only
  try {
    transport ??= nodemailer.createTransport(config.smtpUrl);
    await transport.sendMail({ from: config.mailFrom, to, subject, text, html });
    doc.delivered = true;
  } catch (e) {
    doc.error = String(e.message).slice(0, 300);
  }
  await doc.save();
  return doc;
}

const lines = (o) => o.items.map((i) => `  ${i.qty} x ${i.name} (${i.size} / ${i.color})  ${money(i.unitPrice * i.qty)}`).join("\n");
const link = (o) => `${config.webUrl}/orders/${o._id}?t=${o.accessToken}`;

export const sendOrderConfirmation = (o) => sendMail({
  to: o.email, kind: "order_confirmation", orderNumber: o.number, subject: `Order ${o.number} confirmed`,
  text: `Thanks for your order!\n\n${lines(o)}\n\nSubtotal ${money(o.totals.subtotal)}\nShipping ${money(o.totals.shipping)}\nTotal ${money(o.totals.total)}\n\nTrack your order: ${link(o)}`,
  html: `<h2>Thanks for your order!</h2><pre>${lines(o)}</pre><p><b>Total ${money(o.totals.total)}</b></p><p><a href="${link(o)}">Track your order</a></p>`,
});
export const sendShipped = (o) => sendMail({
  to: o.email, kind: "shipped", orderNumber: o.number, subject: `Your order ${o.number} has shipped`,
  text: `Good news - your order is on its way.\n\nCarrier: ${o.shipment.carrier}\nTracking number: ${o.shipment.trackingNumber}\n\nTrack your order: ${link(o)}`,
  html: `<h2>Your order is on its way</h2><p>Carrier: <b>${o.shipment.carrier}</b><br>Tracking: <b>${o.shipment.trackingNumber}</b></p><p><a href="${link(o)}">Track your order</a></p>`,
});
export const sendDelivered = (o) => sendMail({
  to: o.email, kind: "delivered", orderNumber: o.number, subject: `Your order ${o.number} was delivered`,
  text: `Your order was delivered. We hope you love it!\n\n${link(o)}`, html: `<h2>Delivered</h2><p>We hope you love it!</p>`,
});
