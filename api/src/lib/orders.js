import { HttpError, notFound } from "./errors.js";
import { computeTotals } from "./pricing.js";
import { release, reserve } from "./stock.js";
import { sendDelivered, sendOrderConfirmation, sendShipped } from "./mailer.js";
import { config } from "../config.js";
import { getProvider } from "../payments/index.js";
import { Counter } from "../models/Misc.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";

const MAX_QTY = 10;
const lineOf = (i) => ({ productId: i.product, sku: i.sku, qty: i.qty, name: i.name });
const note = (status, text) => ({ status, note: text, at: new Date() });

async function nextNumber() {
  const c = await Counter.findOneAndUpdate({ _id: "order" }, { $inc: { seq: 1 } }, { returnDocument: "after", upsert: true });
  return `SN-${1000 + c.seq}`;
}

export function serializeOrder(o, { withToken = false } = {}) {
  return {
    id: String(o._id), number: o.number, status: o.status, email: o.email,
    items: o.items.map((i) => ({ productId: String(i.product), sku: i.sku, name: i.name, slug: i.slug, size: i.size, color: i.color, image: i.image, unitPrice: i.unitPrice, qty: i.qty })),
    shippingAddress: o.shippingAddress, shippingMethod: o.shippingMethod, totals: o.totals,
    payment: { provider: o.payment?.provider, mode: o.payment?.mode, status: o.payment?.status, paidAt: o.payment?.paidAt, note: o.payment?.note },
    shipment: o.shipment, timeline: o.timeline, expiresAt: o.expiresAt, createdAt: o.createdAt,
    ...(withToken && { accessToken: o.accessToken }),
  };
}

/** Creates an order: prices come from the DATABASE (never the browser), stock is reserved atomically,
 *  then a payment session is opened with the chosen gateway. */
export async function placeOrder({ user, input }) {
  const wanted = new Map();
  for (const i of input.items) {
    const k = `${i.productId}:${i.sku}`;
    wanted.set(k, { ...i, qty: Math.min(MAX_QTY, (wanted.get(k)?.qty || 0) + i.qty) });
  }
  const products = await Product.find({ _id: { $in: [...new Set(input.items.map((i) => i.productId))] }, active: true });
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const items = [];
  for (const w of wanted.values()) {
    const p = byId.get(w.productId);
    const v = p?.variants.find((x) => x.sku === w.sku);
    if (!p || !v) throw new HttpError(422, "An item in your cart is no longer available", { sku: w.sku });
    const img = p.images.find((im) => im.color === v.color) || p.images[0];
    items.push({ product: p._id, sku: v.sku, name: p.name, slug: p.slug, size: v.size, color: v.color, image: img?.url, unitPrice: p.price, qty: w.qty });
  }
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const totals = computeTotals(subtotal, input.shippingMethod);

  await reserve(items.map(lineOf));   // throws 409 (and rolls back) if anything is unavailable
  let order;
  try {
    order = await Order.create({
      number: await nextNumber(), user: user?._id ?? null, email: input.email, items, totals,
      shippingAddress: input.shippingAddress, shippingMethod: input.shippingMethod,
      payment: { provider: input.provider, status: "pending" },
      expiresAt: new Date(Date.now() + config.reservationMinutes * 60_000),
      timeline: [note("pending_payment", "Order placed, awaiting payment")],
    });
  } catch (e) {
    await release(items.map(lineOf));
    throw e;
  }
  order = await Order.findById(order._id).select("+accessToken");

  try {
    const provider = getProvider(input.provider);
    const { ref, redirectUrl } = await provider.createCheckout(order);
    order.payment.ref = ref;
    order.payment.mode = provider.mode;
    await order.save();
    return { order, redirectUrl };
  } catch (e) {
    console.error("[orders] payment provider error:", e.message);
    await cancelOrder(order._id, "Payment provider error");
    throw new HttpError(502, "We could not start the payment. Please try again.");
  }
}

/** Idempotent: safe to call from webhooks, return pages and retries, in any order, any number of times. */
export async function markPaid(orderId, detail = "Payment received") {
  const paid = await Order.findOneAndUpdate(
    { _id: orderId, status: "pending_payment" },
    { $set: { status: "paid", "payment.status": "paid", "payment.paidAt": new Date() }, $push: { timeline: note("paid", detail) } },
    { returnDocument: "after" },
  ).select("+accessToken");
  if (paid) { await sendOrderConfirmation(paid); return paid; }

  const o = await Order.findById(orderId).select("+accessToken");
  if (!o) throw notFound("Order");
  // Payment arrived AFTER we expired the order and released its stock: try to take the stock back.
  if (o.status === "cancelled" && o.payment.status !== "paid") {
    try {
      await reserve(o.items.map(lineOf));
      Object.assign(o, { status: "paid", restocked: false });
      o.timeline.push(note("paid", "Payment received after expiry; stock re-reserved"));
    } catch {
      o.payment.note = "PAID AFTER CANCELLATION and stock is gone - refund required";
      o.timeline.push(note("cancelled", o.payment.note));
    }
    o.payment.status = "paid";
    o.payment.paidAt = new Date();
    await o.save();
    if (o.status === "paid") await sendOrderConfirmation(o);
  }
  return o;
}

/** Cancels and returns stock exactly once (the `restocked` flag + filter make it safe to race). */
export async function cancelOrder(orderId, reason = "Cancelled") {
  const o = await Order.findOneAndUpdate(
    { _id: orderId, status: { $in: ["pending_payment", "paid", "processing"] }, restocked: false },
    { $set: { status: "cancelled", restocked: true, "payment.status": "expired" }, $push: { timeline: note("cancelled", reason) } },
    { returnDocument: "before" },   // we need the PRE-update document to know if it had been paid
  );
  if (!o) return null;
  await release(o.items.map(lineOf));
  if (o.status === "paid" || o.status === "processing") {
    await Order.updateOne({ _id: orderId }, { $set: { "payment.status": "paid", "payment.note": "Cancelled after payment - refund required in the payment gateway" } });
  }
  return Order.findById(orderId);
}

export async function expireStaleOrders(now = new Date()) {
  const stale = await Order.find({ status: "pending_payment", expiresAt: { $lt: now } }).select("_id");
  for (const { _id } of stale) await cancelOrder(_id, "Payment window expired");
  return stale.length;
}

const ACTIONS = {
  process: { from: ["paid"], to: "processing", text: "Order is being prepared" },
  ship: { from: ["paid", "processing"], to: "shipped", text: "Shipped" },
  deliver: { from: ["shipped"], to: "delivered", text: "Delivered" },
};

/** Admin fulfilment actions. State machine enforced with an atomic status guard. */
export async function applyAction(orderId, action, data = {}) {
  if (action === "cancel") {
    const o = await cancelOrder(orderId, "Cancelled by admin");
    if (!o) throw new HttpError(409, "This order can no longer be cancelled");
    return o;
  }
  const rule = ACTIONS[action];
  if (!rule) throw new HttpError(400, "Unknown action");
  if (action === "ship" && (!data.carrier || !data.trackingNumber)) throw new HttpError(422, "Carrier and tracking number are required");
  const set = { status: rule.to };
  if (action === "ship") Object.assign(set, { "shipment.carrier": data.carrier, "shipment.trackingNumber": data.trackingNumber, "shipment.shippedAt": new Date() });
  if (action === "deliver") set["shipment.deliveredAt"] = new Date();
  const o = await Order.findOneAndUpdate(
    { _id: orderId, status: { $in: rule.from } }, { $set: set, $push: { timeline: note(rule.to, rule.text) } }, { returnDocument: "after" },
  ).select("+accessToken");
  if (!o) throw new HttpError(409, `Cannot ${action} an order in its current state`);
  if (action === "ship") await sendShipped(o);        // "Trigger shipping notifications"
  if (action === "deliver") await sendDelivered(o);
  return o;
}
