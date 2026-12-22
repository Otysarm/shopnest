/** Catalog search & filtering as ONE MongoDB aggregation.
 *
 *  $facet runs several sub-pipelines over the same matched set, so a single round-trip returns the product page
 *  AND the filter-sidebar counts. Each facet ignores its own filter ("disjunctive faceting"), so picking size M
 *  still shows how many products exist in sizes S, L, XL - the behaviour shoppers expect from big retailers. */
import { Product } from "../models/Product.js";

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "One Size"];
export const sizeRank = (s) => {
  const i = SIZE_ORDER.indexOf(s);
  return i >= 0 ? i : Number.isNaN(parseFloat(s)) ? 999 : 100 + parseFloat(s);
};
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The variant-level conditions (size/colour/in-stock) for a filter, optionally leaving one dimension out. */
function variantCond(f, omit) {
  const v = {};
  if (omit !== "size" && f.size?.length) v.size = { $in: f.size };
  if (omit !== "color" && f.color?.length) v.color = { $in: f.color };
  if (f.inStock) v.stock = { $gt: 0 };
  return v;
}

function conditions(f, omit) {
  const and = [];
  if (omit !== "category" && f.category?.length) and.push({ category: { $in: f.category } });
  if (omit !== "price" && (f.minPrice != null || f.maxPrice != null)) {
    and.push({ price: { ...(f.minPrice != null && { $gte: f.minPrice }), ...(f.maxPrice != null && { $lte: f.maxPrice }) } });
  }
  const v = variantCond(f, omit);
  if (Object.keys(v).length) and.push({ variants: { $elemMatch: v } });
  return and;
}
const matchStage = (f, omit) => {
  const and = conditions(f, omit);
  return and.length ? [{ $match: { $and: and } }] : [];
};

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: 1 },
  name: { name: 1, _id: 1 },
};

/** Counts distinct products per variant attribute (size / color) that match all the OTHER filters. */
function variantFacet(f, field, omit) {
  const other = variantCond(f, omit);
  const stage = [];
  if (other.color) stage.push({ "variants.color": other.color });
  if (other.size) stage.push({ "variants.size": other.size });
  if (other.stock) stage.push({ "variants.stock": other.stock });
  return [
    ...matchStage(f, omit),
    { $unwind: "$variants" },
    ...(stage.length ? [{ $match: { $and: stage } }] : []),
    { $group: { _id: { v: `$variants.${field}`, p: "$_id" }, hex: { $first: "$variants.colorHex" } } },   // one row per (value, product)...
    { $group: { _id: "$_id.v", hex: { $first: "$hex" }, count: { $sum: 1 } } },                           // ...then count distinct products per value
  ];
}

export async function searchCatalog(f) {
  const base = { active: true };
  if (f.featured) base.featured = true;
  if (f.sale) base.compareAtPrice = { $gt: 0 };
  if (f.q) {
    const re = new RegExp(escapeRegex(f.q.trim()), "i");   // escaped: user input is never interpreted as a pattern
    base.$or = [{ name: re }, { tags: re }, { category: re }, { description: re }];
  }
  const page = Math.max(1, f.page || 1), limit = Math.min(48, Math.max(1, f.limit || 12));
  const sort = SORTS[f.sort] || SORTS.newest;

  const [out] = await Product.aggregate([
    { $match: base },
    {
      $facet: {
        items: [
          ...matchStage(f),
          { $sort: sort }, { $skip: (page - 1) * limit }, { $limit: limit },
          { $project: { name: 1, slug: 1, price: 1, compareAtPrice: 1, category: 1, images: 1, featured: 1, createdAt: 1,
              "variants.size": 1, "variants.color": 1, "variants.colorHex": 1, "variants.stock": 1 } },
        ],
        total: [...matchStage(f), { $count: "n" }],
        category: [...matchStage(f, "category"), { $group: { _id: "$category", count: { $sum: 1 } } }],
        size: variantFacet(f, "size", "size"),
        color: variantFacet(f, "color", "color"),
        price: [...matchStage(f, "price"), { $group: { _id: null, min: { $min: "$price" }, max: { $max: "$price" } } }],
      },
    },
  ]);

  const total = out.total[0]?.n ?? 0;
  return {
    items: out.items.map(toCard),
    total, page, limit, pages: Math.max(1, Math.ceil(total / limit)),
    facets: {
      category: out.category.map((x) => ({ value: x._id, count: x.count })).sort((a, b) => a.value.localeCompare(b.value)),
      size: out.size.map((x) => ({ value: x._id, count: x.count })).sort((a, b) => sizeRank(a.value) - sizeRank(b.value)),
      color: out.color.map((x) => ({ value: x._id, hex: x.hex, count: x.count })).sort((a, b) => a.value.localeCompare(b.value)),
      price: out.price[0] ? { min: out.price[0].min, max: out.price[0].max } : { min: 0, max: 0 },
    },
  };
}

/** Shapes a product for listing cards: unique colours, sizes, stock summary. */
export function toCard(p) {
  const seen = new Map();
  for (const v of p.variants || []) if (!seen.has(v.color)) seen.set(v.color, { name: v.color, hex: v.colorHex });
  const totalStock = (p.variants || []).reduce((s, v) => s + v.stock, 0);
  return {
    id: String(p._id), name: p.name, slug: p.slug, price: p.price, compareAtPrice: p.compareAtPrice ?? null, category: p.category,
    images: p.images || [], colors: [...seen.values()], inStock: totalStock > 0, featured: !!p.featured,
  };
}
