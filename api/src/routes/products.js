import { Router } from "express";
import { z } from "zod";

import { searchCatalog, toCard } from "../lib/catalog.js";
import { notFound } from "../lib/errors.js";
import { Product } from "../models/Product.js";

const router = Router();
const list = (v) => (v ? String(v).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20) : undefined);
const int = z.coerce.number().int().nonnegative();

const querySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().optional().transform(list),
  size: z.string().optional().transform(list),
  color: z.string().optional().transform(list),
  minPrice: int.optional(), maxPrice: int.optional(),                 // cents
  inStock: z.enum(["1", "true"]).optional().transform((v) => !!v),
  featured: z.enum(["1", "true"]).optional().transform((v) => !!v),
  sale: z.enum(["1", "true"]).optional().transform((v) => !!v),
  sort: z.enum(["newest", "price_asc", "price_desc", "name"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

router.get("/", async (req, res) => {
  res.set("Cache-Control", "public, max-age=15, stale-while-revalidate=60");
  res.json(await searchCatalog(querySchema.parse(req.query)));
});

router.get("/suggest", async (req, res) => {
  const q = z.string().trim().min(2).max(40).parse(req.query.q ?? "");
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const items = await Product.find({ active: true, $or: [{ name: re }, { tags: re }] }).limit(6).select("name slug price images").lean();
  res.json({ items: items.map((p) => ({ name: p.name, slug: p.slug, price: p.price, image: p.images?.[0]?.url })) });
});

router.get("/:slug", async (req, res) => {
  const p = await Product.findOne({ slug: req.params.slug, active: true }).lean();
  if (!p) throw notFound("Product");
  const related = await Product.find({ active: true, category: p.category, _id: { $ne: p._id } }).limit(4).lean();
  res.set("Cache-Control", "public, max-age=10, stale-while-revalidate=30");
  res.json({ product: { ...p, id: String(p._id), _id: undefined, __v: undefined }, related: related.map(toCard) });
});

export default router;
