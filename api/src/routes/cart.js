import { Router } from "express";
import { z } from "zod";

import { computeTotals } from "../lib/pricing.js";
import { Product } from "../models/Product.js";

const router = Router();
const schema = z.object({
  items: z.array(z.object({ productId: z.string().length(24), sku: z.string().max(60), qty: z.number().int().min(1).max(50) })).max(50),
  shippingMethod: z.enum(["standard", "express"]).default("standard"),
});

/** Re-prices a cart from the database and reports problems (removed, sold out, quantity too high). */
router.post("/validate", async (req, res) => {
  const { items, shippingMethod } = schema.parse(req.body);
  const products = await Product.find({ _id: { $in: items.map((i) => i.productId) } }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const lines = items.map((i) => {
    const p = byId.get(i.productId);
    const v = p?.active ? p.variants.find((x) => x.sku === i.sku) : null;
    if (!p || !v) return { ...i, available: false, issue: "no longer available" };
    const img = p.images.find((im) => im.color === v.color) || p.images[0];
    const issue = v.stock === 0 ? "sold out" : i.qty > v.stock ? `only ${v.stock} left` : null;
    return { productId: i.productId, sku: i.sku, qty: i.qty, name: p.name, slug: p.slug, size: v.size, color: v.color, image: img?.url, unitPrice: p.price,
      stock: v.stock, available: v.stock > 0, issue };
  });
  const subtotal = lines.filter((l) => l.unitPrice).reduce((s, l) => s + l.unitPrice * l.qty, 0);
  res.json({ lines, totals: computeTotals(subtotal, shippingMethod), ok: lines.every((l) => !l.issue) });
});

export default router;
