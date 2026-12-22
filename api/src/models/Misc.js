import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
export const Counter = mongoose.models.Counter || mongoose.model("Counter", counterSchema);

/** Outbox: every email the shop sends is stored (so the admin demo works without SMTP). */
const emailSchema = new mongoose.Schema(
  { to: String, subject: String, text: String, html: String, kind: String, orderNumber: String, delivered: Boolean, error: String },
  { timestamps: true },
);
export const Email = mongoose.models.Email || mongoose.model("Email", emailSchema);

/** Processed Stripe event ids (idempotent webhooks). Auto-expires after 30 days. */
const webhookSchema = new mongoose.Schema({ _id: String, type: String, at: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 } });
export const WebhookEvent = mongoose.models.WebhookEvent || mongoose.model("WebhookEvent", webhookSchema);
