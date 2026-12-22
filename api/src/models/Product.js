import mongoose from "mongoose";

export const CATEGORIES = ["apparel", "shoes", "accessories"];

const variantSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    colorHex: { type: String, default: "#cccccc" },
    stock: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "" },
    category: { type: String, enum: CATEGORIES, required: true, index: true },
    tags: [{ type: String, lowercase: true, trim: true }],
    price: { type: Number, required: true, min: 0 },            // integer cents
    compareAtPrice: { type: Number, min: 0, default: null },   // "was" price for sales
    images: [{ _id: false, url: String, alt: String, color: String }],
    variants: [variantSchema],
    specs: [String],
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    featured: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
schema.index({ "variants.sku": 1 }, { unique: true });   // SKUs are globally unique
schema.index({ active: 1, createdAt: -1 });
schema.index({ active: 1, price: 1 });

export const Product = mongoose.models.Product || mongoose.model("Product", schema);
