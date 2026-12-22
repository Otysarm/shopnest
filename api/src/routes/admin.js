import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import { requireAdmin } from "../lib/auth.js";
import { HttpError, notFound } from "../lib/errors.js";
import { applyAction, serializeOrder } from "../lib/orders.js";
import { streamPackingSlip } from "../lib/packingSlip.js";
import { emitStock } from "../lib/realtime.js";
import { Email } from "../models/Misc.js";
import { Order, ORDER_STATUSES } from "../models/Order.js";
import { CATEGORIES, Product } from "../models/Product.js";

const router = Router();
router.use(requireAdmin);

const slugify = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const REVENUE_STATUSES = ["paid", "processing", "shipped", "delivered"];

/* ----------------------------- dashboard ----------------------------- */
router.get("/stats", async (_req, res) => {
  const since30 = new Date(Date.now() - 30 * 86400_000), since14 = new Date(Date.now() - 13 * 86400_000);
  since14.setUTCHours(0, 0, 0, 0);
  const [rev, byStatus, daily, stock, recent] = await Promise.all([
    Order.aggregate([{ $match: { status: { $in: REVENUE_STATUSES }, "payment.paidAt": { $gte: since30 } } }, { $group: { _id: null, revenue: { $sum: "$totals.total" }, orders: { $sum: 1 } } }]),
    Order.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { status: { $in: REVENUE_STATUSES }, "payment.paidAt": { $gte: since14 } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$payment.paidAt" } }, revenue: { $sum: "$totals.total" }, orders: { $sum: 1 } } },
    ]),
    Product.aggregate([
      { $match: { active: true } }, { $unwind: "$variants" },
      { $group: { _id: null,
          out: { $sum: { $cond: [{ $eq: ["$variants.stock", 0] }, 1, 0] } },
          low: { $sum: { $cond: [{ $and: [{ $gt: ["$variants.stock", 0] }, { $lte: ["$variants.stock", "$lowStockThreshold"] }] }, 1, 0] } },
          units: { $sum: "$variants.stock" } } },
    ]),
    Order.find({ status: { $ne: "pending_payment" } }).sort({ createdAt: -1 }).limit(6),
  ]);
  const series = [];
  const map = new Map(daily.map((d) => [d._id, d]));
  for (let i = 13; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    series.push({ day, revenue: map.get(day)?.revenue ?? 0, orders: map.get(day)?.orders ?? 0 });
  }
  res.json({
    revenue30d: rev[0]?.revenue ?? 0, orders30d: rev[0]?.orders ?? 0,
    byStatus: Object.fromEntries(ORDER_STATUSES.map((s) => [s, byStatus.find((x) => x._id === s)?.n ?? 0])),
    stock: { lowVariants: stock[0]?.low ?? 0, outVariants: stock[0]?.out ?? 0, units: stock[0]?.units ?? 0 },
    series, recent: recent.map((o) => serializeOrder(o)),
  });
});

/* ------------------------------ products ------------------------------ */
const variantIn = z.object({ sku: z.string().trim().min(2).max(40), size: z.string().trim().min(1).max(20), color: z.string().trim().min(1).max(30),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#cccccc"), stock: z.number().int().min(0).max(100000).default(0) });
const productIn = z.object({
  name: z.string().trim().min(1).max(140), slug: z.string().trim().max(160).optional(), description: z.string().max(5000).default(""),
  category: z.enum(CATEGORIES), tags: z.array(z.string().trim().max(30)).max(20).default([]),
  price: z.number().int().min(0).max(10_000_000), compareAtPrice: z.number().int().min(0).nullable().default(null),
  images: z.array(z.object({ url: z.string().trim().min(1).max(500), alt: z.string().max(200).default(""), color: z.string().max(30).optional() })).max(30).default([]),
  variants: z.array(variantIn).min(1).max(200), specs: z.array(z.string().max(200)).max(20).default([]),
  lowStockThreshold: z.number().int().min(0).max(1000).default(5), featured: z.boolean().default(false), active: z.boolean().default(true),
});

router.get("/products", async (req, res) => {
  const q = String(req.query.q ?? "").trim().slice(0, 60), status = String(req.query.status ?? "all");
  const page = Math.max(1, Number(req.query.page) || 1), limit = 25;
  const match = {};
  if (q) { const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); match.$or = [{ name: re }, { "variants.sku": re }, { category: re }]; }
  const pipeline = [
    { $match: match },
    { $addFields: {
        totalStock: { $sum: "$variants.stock" },
        outVariants: { $size: { $filter: { input: "$variants", cond: { $eq: ["$$this.stock", 0] } } } },
        lowVariants: { $size: { $filter: { input: "$variants", cond: { $and: [{ $gt: ["$$this.stock", 0] }, { $lte: ["$$this.stock", "$lowStockThreshold"] }] } } } } } },
    ...(status === "low" ? [{ $match: { lowVariants: { $gt: 0 } } }] : status === "out" ? [{ $match: { outVariants: { $gt: 0 } } }] : status === "archived" ? [{ $match: { active: false } }] : []),
    { $sort: { updatedAt: -1 } },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "n" }] } },
  ];
  const [out] = await Product.aggregate(pipeline);
  res.json({ items: out.items.map((p) => ({ ...p, id: String(p._id) })), total: out.total[0]?.n ?? 0, page, pages: Math.max(1, Math.ceil((out.total[0]?.n ?? 0) / limit)) });
});

router.get("/products/:id", async (req, res) => {
  const p = await Product.findById(req.params.id).lean();
  if (!p) throw notFound("Product");
  res.json({ product: { ...p, id: String(p._id) } });
});

router.post("/products", async (req, res) => {
  const data = productIn.parse(req.body);
  const skus = data.variants.map((v) => v.sku);
  if (new Set(skus).size !== skus.length) throw new HttpError(422, "Duplicate SKUs in this product");
  const p = await Product.create({ ...data, slug: slugify(data.slug || data.name) });
  res.status(201).json({ product: { ...p.toObject(), id: String(p._id) } });
});

/** Updating a product never overwrites live stock of existing SKUs (orders may be reserving it right now);
 *  stock is changed through the dedicated, atomic variant endpoint below. */
router.put("/products/:id", async (req, res) => {
  const data = productIn.parse(req.body);
  const p = await Product.findById(req.params.id);
  if (!p) throw notFound("Product");
  const skus = data.variants.map((v) => v.sku);
  if (new Set(skus).size !== skus.length) throw new HttpError(422, "Duplicate SKUs in this product");
  const live = new Map(p.variants.map((v) => [v.sku, v.stock]));
  p.set({ ...data, slug: slugify(data.slug || data.name), variants: data.variants.map((v) => ({ ...v, stock: live.has(v.sku) ? live.get(v.sku) : v.stock })) });
  await p.save();
  res.json({ product: { ...p.toObject(), id: String(p._id) } });
});

router.delete("/products/:id", async (req, res) => {   // soft delete: past orders keep referencing the product
  const p = await Product.findByIdAndUpdate(req.params.id, { active: false }, { returnDocument: "after" });
  if (!p) throw notFound("Product");
  res.json({ product: { id: String(p._id), active: p.active } });
});

/** Real-time stock control. `stock` sets an absolute count; `delta` adds/removes (never below zero). */
router.patch("/products/:id/variants/:sku", async (req, res) => {
  const body = z.union([z.object({ stock: z.number().int().min(0).max(100000) }), z.object({ delta: z.number().int().min(-100000).max(100000) })]).parse(req.body);
  const elem = { sku: req.params.sku };
  if ("delta" in body && body.delta < 0) elem.stock = { $gte: -body.delta };   // refuse to go below zero
  const filter = { _id: req.params.id, variants: { $elemMatch: elem } };
  const update = "stock" in body ? { $set: { "variants.$.stock": body.stock } } : { $inc: { "variants.$.stock": body.delta } };
  const doc = await Product.findOneAndUpdate(filter, update, { returnDocument: "after", projection: { variants: { $elemMatch: { sku: req.params.sku } } } });
  if (!doc) throw new HttpError(409, "Variant not found, or the change would make stock negative");
  const stock = doc.variants[0].stock;
  emitStock(req.params.id, req.params.sku, stock);
  res.json({ sku: req.params.sku, stock });
});

/* ------------------------------- orders ------------------------------- */
router.get("/orders", async (req, res) => {
  const status = String(req.query.status ?? ""), q = String(req.query.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Number(req.query.page) || 1), limit = 20;
  const filter = {};
  if (ORDER_STATUSES.includes(status)) filter.status = status;
  else if (status !== "all") filter.status = { $ne: "pending_payment" };   // default view hides abandoned checkouts
  if (q) { const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); filter.$or = [{ number: re }, { email: re }, { "shippingAddress.name": re }]; }
  const [items, total] = await Promise.all([Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Order.countDocuments(filter)]);
  res.json({ items: items.map((o) => serializeOrder(o)), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

router.get("/orders/:id", async (req, res) => {
  const o = await Order.findById(req.params.id);
  if (!o) throw notFound("Order");
  res.json({ order: serializeOrder(o) });
});

router.post("/orders/:id/action", async (req, res) => {
  const body = z.object({ action: z.enum(["process", "ship", "deliver", "cancel"]), carrier: z.string().trim().max(40).optional(), trackingNumber: z.string().trim().max(60).optional() }).parse(req.body);
  const o = await applyAction(req.params.id, body.action, body);
  res.json({ order: serializeOrder(o) });
});

router.get("/orders/:id/packing-slip", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound("Order");
  const o = await Order.findById(req.params.id);
  if (!o) throw notFound("Order");
  res.set({ "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="packing-slip-${o.number}.pdf"` });
  streamPackingSlip(o, res);
});

router.get("/emails", async (_req, res) => {
  res.json({ items: await Email.find().sort({ createdAt: -1 }).limit(30).select("-html").lean() });
});

export default router;
