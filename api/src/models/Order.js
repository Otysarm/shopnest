import crypto from "node:crypto";
import mongoose from "mongoose";

export const ORDER_STATUSES = ["pending_payment", "paid", "processing", "shipped", "delivered", "cancelled"];

const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    sku: String, name: String, size: String, color: String, image: String, slug: String,
    unitPrice: Number, qty: Number,
  },
  { _id: false },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    accessToken: { type: String, default: () => crypto.randomBytes(18).toString("hex"), select: false },
    items: [itemSchema],
    shippingAddress: {
      name: String, line1: String, line2: String, city: String, state: String, postalCode: String, country: String, phone: String,
    },
    shippingMethod: { type: String, enum: ["standard", "express"], default: "standard" },
    totals: { subtotal: Number, shipping: Number, tax: { type: Number, default: 0 }, total: Number },
    status: { type: String, enum: ORDER_STATUSES, default: "pending_payment", index: true },
    payment: {
      provider: { type: String, enum: ["stripe", "paypal"] },
      mode: { type: String, enum: ["live", "mock"], default: "mock" },
      ref: String,                // Stripe Checkout Session id / PayPal order id
      status: { type: String, enum: ["pending", "paid", "failed", "expired"], default: "pending" },
      paidAt: Date,
      note: String,
    },
    shipment: { carrier: String, trackingNumber: String, shippedAt: Date, deliveredAt: Date },
    expiresAt: { type: Date, index: true },   // unpaid orders release their stock after this
    restocked: { type: Boolean, default: false },
    timeline: [{ _id: false, status: String, note: String, at: { type: Date, default: Date.now } }],
  },
  { timestamps: true },
);
schema.index({ createdAt: -1 });

export const Order = mongoose.models.Order || mongoose.model("Order", schema);
