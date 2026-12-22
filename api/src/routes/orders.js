import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import { HttpError, notFound } from "../lib/errors.js";
import { cancelOrder, placeOrder, serializeOrder } from "../lib/orders.js";
import { requireAuth } from "../lib/auth.js";
import { Order } from "../models/Order.js";

const router = Router();
const limiter = rateLimit({ windowMs: 10 * 60_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false, skip: () => process.env.NODE_ENV === "test" });

const str = (max, min = 1) => z.string().trim().min(min).max(max);
const createSchema = z.object({
  items: z.array(z.object({ productId: z.string().length(24), sku: str(60), qty: z.number().int().min(1).max(10) })).min(1).max(30),
  email: z.string().trim().email().max(254),
  shippingAddress: z.object({
    name: str(100), line1: str(150), line2: z.string().trim().max(150).optional().default(""), city: str(80),
    state: str(60), postalCode: str(20), country: str(2, 2).transform((c) => c.toUpperCase()), phone: z.string().trim().max(30).optional().default(""),
  }),
  shippingMethod: z.enum(["standard", "express"]).default("standard"),
  provider: z.enum(["stripe", "paypal"]),
});

router.post("/", limiter, async (req, res) => {
  const input = createSchema.parse(req.body);
  const { order, redirectUrl } = await placeOrder({ user: req.user, input });
  res.status(201).json({ order: serializeOrder(order, { withToken: true }), redirectUrl });
});

router.get("/", requireAuth, async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ orders: orders.map((o) => serializeOrder(o)) });
});

/** Owner (signed in), admin, or anyone holding the secret link token from the confirmation email. */
router.get("/:id", async (req, res) => {
  const o = await Order.findById(req.params.id).select("+accessToken");
  if (!o) throw notFound("Order");
  const owner = req.user && o.user && String(o.user) === String(req.user._id);
  const tokenOk = typeof req.query.t === "string" && req.query.t.length > 10 && req.query.t === o.accessToken;
  if (!owner && !tokenOk && req.user?.role !== "admin") throw new HttpError(404, "Order not found");   // 404, not 403: don't confirm existence
  res.json({ order: serializeOrder(o) });
});

/** The shopper backed out of the payment page: free the reserved stock right away instead of waiting for expiry. */
router.post("/:id/cancel", async (req, res) => {
  const { token } = z.object({ token: z.string().min(10) }).parse(req.body);
  const o = await Order.findById(req.params.id).select("+accessToken");
  if (!o || o.accessToken !== token) throw notFound("Order");
  if (o.status === "pending_payment") await cancelOrder(o._id, "Payment cancelled by shopper");
  res.json({ order: serializeOrder(await Order.findById(o._id)) });
});

export default router;