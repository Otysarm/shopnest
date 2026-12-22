import express, { Router } from "express";
import { z } from "zod";

import { config } from "../config.js";
import { HttpError, notFound } from "../lib/errors.js";
import { cancelOrder, markPaid, serializeOrder } from "../lib/orders.js";
import { getProvider, paymentConfig } from "../payments/index.js";
import { Order } from "../models/Order.js";
import { WebhookEvent } from "../models/Misc.js";

export const webhookRouter = Router();
const router = Router();

router.get("/config", (_req, res) => res.json(paymentConfig()));

/** Stripe -> us. Mounted BEFORE express.json() because the signature is computed over the raw bytes. */
webhookRouter.post("/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const provider = getProvider("stripe");
  if (provider.mode !== "live") throw new HttpError(400, "Stripe is not configured");
  let event;
  try {
    event = provider.verifyWebhook(req.body, req.headers["stripe-signature"]);
  } catch {
    throw new HttpError(400, "Invalid webhook signature");
  }
  // De-duplicate: Stripe retries events, and we must handle each exactly once.
  const fresh = await WebhookEvent.updateOne({ _id: event.id }, { $setOnInsert: { type: event.type } }, { upsert: true });
  if (!fresh.upsertedCount) return res.json({ received: true, duplicate: true });

  const obj = event.data.object;
  const orderId = obj.metadata?.orderId || obj.client_reference_id;
  if (orderId) {
    if (event.type === "checkout.session.completed" && obj.payment_status === "paid") await markPaid(orderId, "Paid via Stripe");
    else if (event.type === "checkout.session.async_payment_succeeded") await markPaid(orderId, "Paid via Stripe (async)");
    else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") await cancelOrder(orderId, "Stripe session expired or failed");
  }
  res.json({ received: true });
});

const lookup = async (id, token) => {
  const o = await Order.findById(id).select("+accessToken");
  if (!o || !token || token !== o.accessToken) throw notFound("Order");
  return o;
};

/** PayPal redirect flow: the shopper returns here and we capture the approved PayPal order server-side. */
router.post("/paypal/capture", async (req, res) => {
  const { orderId, token, paypalOrderId } = z.object({ orderId: z.string().length(24), token: z.string(), paypalOrderId: z.string().min(5).max(64) }).parse(req.body);
  const order = await lookup(orderId, token);
  if (order.payment.provider !== "paypal" || order.payment.ref !== paypalOrderId) throw new HttpError(400, "PayPal order does not match");
  if (order.payment.status === "paid") return res.json({ order: serializeOrder(order) });

  const provider = getProvider("paypal");
  if (provider.mode !== "live") throw new HttpError(400, "PayPal is not configured");
  const result = await provider.capture(paypalOrderId);
  if (!result.completed) throw new HttpError(402, "PayPal payment was not completed");
  if (result.amount !== order.totals.total || result.currency !== config.currency) {   // never trust: compare what was actually paid
    throw new HttpError(409, "Paid amount does not match the order total; contact support");
  }
  res.json({ order: serializeOrder(await markPaid(orderId, "Paid via PayPal")) });
});

/** Mock gateway "Pay" / "Decline" buttons. Exists only while the provider is in mock mode. */
router.post("/mock/complete", async (req, res) => {
  const { orderId, token, outcome } = z.object({ orderId: z.string().length(24), token: z.string(), outcome: z.enum(["success", "fail"]) }).parse(req.body);
  const order = await lookup(orderId, token);
  if (getProvider(order.payment.provider).mode !== "mock") throw new HttpError(400, "Mock payments are disabled");
  const updated = outcome === "success" ? await markPaid(orderId, `Paid via ${order.payment.provider} (demo gateway)`) : await cancelOrder(orderId, "Demo payment declined");
  res.json({ order: serializeOrder(updated ?? order) });
});

export default router;
