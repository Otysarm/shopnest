import http from "node:http";
import Stripe from "stripe";
import { io as ioClient } from "socket.io-client";
import { Server } from "socket.io";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { connectDb, disconnectDb } from "../src/db.js";
import { expireStaleOrders, markPaid } from "../src/lib/orders.js";
import { setIo } from "../src/lib/realtime.js";
import { __setProviders } from "../src/payments/index.js";
import { createPayPalProvider } from "../src/payments/paypal.js";
import { createStripeProvider } from "../src/payments/stripe.js";
import { Email } from "../src/models/Misc.js";
import { Order } from "../src/models/Order.js";
import { Product } from "../src/models/Product.js";
import { seed } from "../src/seed.js";

const app = createApp();
const addr = { name: "Test Shopper", line1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701", country: "us" };
let admin, customer;

const login = async (email, password) => { const a = request.agent(app); await a.post("/api/auth/login").send({ email, password }).expect(200); return a; };
const bySlug = (slug) => Product.findOne({ slug });
const firstVariant = async (slug, min = 5) => { const p = await bySlug(slug); const v = p.variants.find((x) => x.stock >= min); return { p, v }; };
const stockOf = async (id, sku) => (await Product.findById(id)).variants.find((x) => x.sku === sku).stock;
const orderBody = (items, extra = {}) => ({ items, email: "shopper@example.com", shippingAddress: addr, shippingMethod: "standard", provider: "stripe", ...extra });

beforeAll(async () => {
  await connectDb(process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017/shopnest_test");
});
beforeEach(async () => {
  __setProviders({});
  await seed({ withOrders: false, quiet: true });
  admin = await login("admin@shopnest.test", "Admin123!");
  customer = await login("customer@shopnest.test", "Customer123!");
});
afterAll(async () => { await disconnectDb(); });

describe("catalog: one aggregation for results + facets", () => {
  it("returns cards and facet counts", async () => {
    const { body } = await request(app).get("/api/products").expect(200);
    expect(body.total).toBe(12);
    expect(body.items).toHaveLength(12);
    expect(body.facets.category.map((c) => c.value)).toEqual(["accessories", "apparel", "shoes"]);
    expect(body.facets.size.map((s) => s.value).slice(0, 5)).toEqual(["XS", "S", "M", "L", "XL"]);   // canonical size order, not alphabetical
    expect(body.facets.color.length).toBeGreaterThan(5);
    expect(body.items[0].colors[0]).toHaveProperty("hex");
  });
  it("filters by category but keeps the other category counts (disjunctive facets)", async () => {
    const { body } = await request(app).get("/api/products?category=shoes").expect(200);
    expect(body.items.every((i) => i.category === "shoes")).toBe(true);
    expect(body.total).toBe(2);
    expect(body.facets.category.find((c) => c.value === "apparel").count).toBe(7);   // not collapsed to 0
  });
  it("matches size and colour on the SAME variant, and only in-stock when asked", async () => {
    const p = await bySlug("everyday-tee");
    await Product.updateOne({ _id: p._id }, { $set: { "variants.$[v].stock": 0 } }, { arrayFilters: [{ "v.size": "M", "v.color": "Black" }] });
    const hit = await request(app).get("/api/products?q=everyday&size=M&color=Black&inStock=1").expect(200);
    expect(hit.body.total).toBe(0);                                    // the one Black/M variant is sold out
    const any = await request(app).get("/api/products?q=everyday&size=M&color=Black").expect(200);
    expect(any.body.total).toBe(1);                                    // without inStock it still exists
  });
  it("filters by price range, searches, sorts and paginates", async () => {
    const range = await request(app).get("/api/products?minPrice=5000&maxPrice=9000&sort=price_asc").expect(200);
    const prices = range.body.items.map((i) => i.price);
    expect(prices.every((x) => x >= 5000 && x <= 9000)).toBe(true);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect((await request(app).get("/api/products?q=hood")).body.items.map((i) => i.slug)).toEqual(["heavyweight-hoodie"]);
    const p1 = await request(app).get("/api/products?limit=5&page=1&sort=name"), p3 = await request(app).get("/api/products?limit=5&page=3&sort=name");
    expect(p1.body.pages).toBe(3);
    expect(p1.body.items).toHaveLength(5);
    expect(p3.body.items).toHaveLength(2);
  });
  it("treats search text literally and rejects operator injection", async () => {
    expect((await request(app).get("/api/products?q=.*")).body.total).toBe(0);              // regex chars are escaped
    // Express 5 does not turn "category[$ne]=x" into an object, so it can never act as a Mongo operator: it is just ignored.
    expect((await request(app).get("/api/products?category[$ne]=apparel")).body.total).toBe(12);
    // JSON bodies CAN carry operator objects, so every body is validated: this classic login bypass is refused.
    await request(app).post("/api/auth/login").send({ email: { $ne: null }, password: { $ne: null } }).expect(422);
  });
  it("hides archived products and serves a product with related items", async () => {
    await Product.updateOne({ slug: "dad-cap" }, { active: false });
    expect((await request(app).get("/api/products")).body.total).toBe(11);
    expect((await request(app).get("/api/products/dad-cap")).status).toBe(404);
    const { body } = await request(app).get("/api/products/everyday-tee").expect(200);
    expect(body.product.variants.length).toBeGreaterThan(5);
    expect(body.related.length).toBeGreaterThan(0);
    expect(body.related.every((r) => r.category === "apparel" && r.slug !== "everyday-tee")).toBe(true);
  });
});

describe("auth & access control", () => {
  it("registers, sets an httpOnly cookie, and never leaks the password hash", async () => {
    const res = await request(app).post("/api/auth/register").send({ name: "New Person", email: "New@Example.com", password: "longenough1" }).expect(201);
    expect(res.headers["set-cookie"][0]).toMatch(/HttpOnly/i);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|longenough1/);
    expect(res.body.user.role).toBe("customer");
    await request(app).post("/api/auth/register").send({ name: "Dup", email: "new@example.com", password: "longenough1" }).expect(409);
    await request(app).post("/api/auth/register").send({ name: "Weak", email: "weak@example.com", password: "short" }).expect(422);
  });
  it("rejects bad credentials and protects admin routes by role", async () => {
    await request(app).post("/api/auth/login").send({ email: "customer@shopnest.test", password: "wrong" }).expect(401);
    await request(app).get("/api/admin/stats").expect(401);
    await customer.get("/api/admin/stats").expect(403);
    await customer.get("/api/admin/products").expect(403);
    await admin.get("/api/admin/stats").expect(200);
    expect((await customer.get("/api/auth/me")).body.user.email).toBe("customer@shopnest.test");
  });
});

describe("checkout, pricing and stock", () => {
  it("prices from the database (ignores client-supplied prices) and reserves stock", async () => {
    const { p, v } = await firstVariant("everyday-tee", 5);
    const before = v.stock;
    const res = await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 2, unitPrice: 1 }])).expect(201);
    expect(res.body.order.totals).toMatchObject({ subtotal: 5600, shipping: 599, total: 6199 });
    expect(res.body.order.status).toBe("pending_payment");
    expect(res.body.redirectUrl).toContain("/checkout/mock-pay");
    expect(res.body.order.accessToken).toBeTruthy();
    expect(await stockOf(p._id, v.sku)).toBe(before - 2);
  });
  it("gives free standard shipping over the threshold, and charges express always", async () => {
    const { p, v } = await firstVariant("leather-chelsea-boot", 1);
    const free = await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }])).expect(201);
    expect(free.body.order.totals.shipping).toBe(0);
    const { p: t, v: tv } = await firstVariant("dad-cap", 1);
    const exp = await request(app).post("/api/orders").send(orderBody([{ productId: String(t._id), sku: tv.sku, qty: 1 }], { shippingMethod: "express" })).expect(201);
    expect(exp.body.order.totals.shipping).toBe(1499);
  });
  it("NEVER oversells: 6 concurrent buyers of the last unit -> exactly one wins", async () => {
    const { p, v } = await firstVariant("everyday-tee", 1);
    await Product.updateOne({ _id: p._id, "variants.sku": v.sku }, { $set: { "variants.$.stock": 1 } });
    const results = await Promise.all(Array.from({ length: 6 }, () =>
      request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }]))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
    expect(await stockOf(p._id, v.sku)).toBe(0);
  });
  it("is all-or-nothing: if line 2 is unavailable, line 1 is returned to stock", async () => {
    const a = await firstVariant("everyday-tee", 3), b = await firstVariant("dad-cap", 1);
    const before = await stockOf(a.p._id, a.v.sku);
    await Product.updateOne({ _id: b.p._id, "variants.sku": b.v.sku }, { $set: { "variants.$.stock": 0 } });
    await request(app).post("/api/orders").send(orderBody([{ productId: String(a.p._id), sku: a.v.sku, qty: 2 }, { productId: String(b.p._id), sku: b.v.sku, qty: 1 }])).expect(409);
    expect(await stockOf(a.p._id, a.v.sku)).toBe(before);
  });
  it("validates carts against live stock and rejects malformed orders", async () => {
    const { p, v } = await firstVariant("everyday-tee", 1);
    const r = await request(app).post("/api/cart/validate").send({ items: [{ productId: String(p._id), sku: v.sku, qty: 50 }] }).expect(200);
    expect(r.body.ok).toBe(false);
    expect(r.body.lines[0].issue).toMatch(/only \d+ left/);
    await request(app).post("/api/orders").send({ items: [], email: "bad" }).expect(422);
    await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: "NOPE", qty: 1 }])).expect(422);
  });
  it("only lets the owner, an admin, or the secret-link holder read an order", async () => {
    const { p, v } = await firstVariant("everyday-tee", 1);
    const o = (await customer.post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }]))).body.order;
    await customer.get(`/api/orders/${o.id}`).expect(200);
    await admin.get(`/api/orders/${o.id}`).expect(200);
    await request(app).get(`/api/orders/${o.id}?t=${o.accessToken}`).expect(200);
    await request(app).get(`/api/orders/${o.id}`).expect(404);
    await request(app).get(`/api/orders/${o.id}?t=wrongtokenwrongtoken`).expect(404);
    expect((await customer.get("/api/orders")).body.orders).toHaveLength(1);
  });
});

describe("payment lifecycle (mock gateway)", () => {
  const place = async (slug = "everyday-tee", qty = 1, agent = request(app)) => {
    const { p, v } = await firstVariant(slug, qty);
    const r = await agent.post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty }])).expect(201);
    return { order: r.body.order, p, v };
  };
  it("success: marks paid once, emails once, and is idempotent", async () => {
    const { order } = await place();
    const body = { orderId: order.id, token: order.accessToken, outcome: "success" };
    await request(app).post("/api/payments/mock/complete").send(body).expect(200);
    await request(app).post("/api/payments/mock/complete").send(body).expect(200);
    const o = await Order.findById(order.id);
    expect(o.status).toBe("paid");
    expect(o.timeline.filter((t) => t.status === "paid")).toHaveLength(1);
    expect(await Email.countDocuments({ kind: "order_confirmation", orderNumber: order.number })).toBe(1);
  });
  it("decline: cancels and returns the stock", async () => {
    const { order, p, v } = await place("everyday-tee", 2);
    const reserved = await stockOf(p._id, v.sku);
    await request(app).post("/api/payments/mock/complete").send({ orderId: order.id, token: order.accessToken, outcome: "fail" }).expect(200);
    expect((await Order.findById(order.id)).status).toBe("cancelled");
    expect(await stockOf(p._id, v.sku)).toBe(reserved + 2);
  });
  it("lets the shopper cancel an unpaid order (releases stock), but not a paid one", async () => {
    const { order, p, v } = await place("everyday-tee", 2);
    const reserved = await stockOf(p._id, v.sku);
    await request(app).post(`/api/orders/${order.id}/cancel`).send({ token: "nope".repeat(5) }).expect(404);
    await request(app).post(`/api/orders/${order.id}/cancel`).send({ token: order.accessToken }).expect(200);
    expect(await stockOf(p._id, v.sku)).toBe(reserved + 2);
    const paid = await place();
    await request(app).post("/api/payments/mock/complete").send({ orderId: paid.order.id, token: paid.order.accessToken, outcome: "success" });
    expect((await request(app).post(`/api/orders/${paid.order.id}/cancel`).send({ token: paid.order.accessToken })).body.order.status).toBe("paid");
  });
  it("rejects a wrong access token", async () => {
    const { order } = await place();
    await request(app).post("/api/payments/mock/complete").send({ orderId: order.id, token: "x".repeat(20), outcome: "success" }).expect(404);
  });
  it("expires unpaid orders and returns stock; a late payment re-reserves it", async () => {
    const { order, p, v } = await place("everyday-tee", 1);
    const reserved = await stockOf(p._id, v.sku);
    await Order.updateOne({ _id: order.id }, { expiresAt: new Date(Date.now() - 1000) });
    expect(await expireStaleOrders()).toBe(1);
    expect(await stockOf(p._id, v.sku)).toBe(reserved + 1);
    const late = await markPaid(order.id, "late webhook");
    expect(late.status).toBe("paid");
    expect(await stockOf(p._id, v.sku)).toBe(reserved);
  });
  it("late payment with no stock left is flagged for refund, never silently lost", async () => {
    const { order, p, v } = await place("everyday-tee", 1);
    await Order.updateOne({ _id: order.id }, { expiresAt: new Date(Date.now() - 1000) });
    await expireStaleOrders();
    await Product.updateOne({ _id: p._id, "variants.sku": v.sku }, { $set: { "variants.$.stock": 0 } });
    const late = await markPaid(order.id);
    expect(late.status).toBe("cancelled");
    expect(late.payment.status).toBe("paid");
    expect(late.payment.note).toMatch(/refund required/);
  });
});

describe("Stripe webhook (real signature verification, no network)", () => {
  const secret = "whsec_test_secret";
  const stripe = new Stripe("sk_test_dummy");
  const useLive = () => {
    const real = createStripeProvider({ client: stripe });
    __setProviders({ stripe: { ...real, createCheckout: async () => ({ ref: "cs_test_123", redirectUrl: "https://checkout.stripe.test/cs_test_123" }),
      verifyWebhook: (raw, sig) => real.verifyWebhook(raw, sig, secret) } });
  };
  const send = (event, sig) => {
    const payload = JSON.stringify(event);
    const header = sig ?? stripe.webhooks.generateTestHeaderString({ payload, secret });
    return request(app).post("/api/payments/stripe/webhook").set("stripe-signature", header).set("content-type", "application/json").send(payload);
  };
  const ev = (id, type, orderId, extra = {}) => ({ id, type, data: { object: { metadata: { orderId }, payment_status: "paid", ...extra } } });

  it("accepts a correctly signed event, marks the order paid, and ignores replays", async () => {
    useLive();
    const { p, v } = await firstVariant("everyday-tee", 1);
    const o = (await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }]))).body.order;
    expect((await Order.findById(o.id)).payment).toMatchObject({ mode: "live", ref: "cs_test_123" });
    await send(ev("evt_1", "checkout.session.completed", o.id)).expect(200);
    expect((await Order.findById(o.id)).status).toBe("paid");
    const replay = await send(ev("evt_1", "checkout.session.completed", o.id)).expect(200);
    expect(replay.body.duplicate).toBe(true);
    expect(await Email.countDocuments({ kind: "order_confirmation" })).toBe(1);
  });
  it("rejects forged signatures and does not touch the order", async () => {
    useLive();
    const { p, v } = await firstVariant("everyday-tee", 1);
    const o = (await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }]))).body.order;
    await send(ev("evt_2", "checkout.session.completed", o.id), "t=1,v1=deadbeef").expect(400);
    expect((await Order.findById(o.id)).status).toBe("pending_payment");
  });
  it("cancels and restocks when the Checkout Session expires", async () => {
    useLive();
    const { p, v } = await firstVariant("everyday-tee", 2);
    const before = await stockOf(p._id, v.sku);
    const o = (await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 2 }]))).body.order;
    await send(ev("evt_3", "checkout.session.expired", o.id, { payment_status: "unpaid" })).expect(200);
    expect((await Order.findById(o.id)).status).toBe("cancelled");
    expect(await stockOf(p._id, v.sku)).toBe(before);
  });
  it("builds a correct Stripe Checkout Session (line items, shipping, ids)", async () => {
    let params, opts;
    const fake = { checkout: { sessions: { create: async (a, b) => { params = a; opts = b; return { id: "cs_1", url: "https://x" }; } } }, webhooks: {} };
    const provider = createStripeProvider({ client: fake });
    const order = { _id: "abc", number: "SN-1001", email: "a@b.co", accessToken: "tok", shippingMethod: "standard", totals: { shipping: 599 },
      items: [{ name: "Tee", size: "M", color: "Black", sku: "ET-BLA-M", unitPrice: 2800, qty: 2 }] };
    expect(await provider.createCheckout(order)).toEqual({ ref: "cs_1", redirectUrl: "https://x" });
    expect(params.line_items).toHaveLength(2);
    expect(params.line_items[0]).toMatchObject({ quantity: 2, price_data: { unit_amount: 2800, currency: "usd" } });
    expect(params.line_items[1].price_data.unit_amount).toBe(599);
    expect(params).toMatchObject({ mode: "payment", client_reference_id: "abc", customer_email: "a@b.co" });
    expect(params.success_url).toContain("/checkout/success?order=abc&t=tok");
    expect(opts.idempotencyKey).toBe("order-abc");
  });
});

describe("PayPal Orders v2 (fake PayPal server)", () => {
  function fakePayPal({ captureAmount } = {}) {
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      calls.push({ url, init });
      const json = (obj, status = 200) => ({ ok: status < 300, status, json: async () => obj });
      if (url.endsWith("/v1/oauth2/token")) return json({ access_token: "AT", expires_in: 3600 });
      if (url.endsWith("/v2/checkout/orders")) return json({ id: "PP-ORDER-1", links: [{ rel: "payer-action", href: "https://paypal.test/approve/PP-ORDER-1" }] }, 201);
      if (url.endsWith("/capture")) {
        const order = JSON.parse(calls.find((c) => c.url.endsWith("/v2/checkout/orders")).init.body);
        const value = captureAmount ?? order.purchase_units[0].amount.value;
        return json({ status: "COMPLETED", purchase_units: [{ payments: { captures: [{ id: "CAP1", status: "COMPLETED", amount: { value, currency_code: "USD" } }] } }] });
      }
      return json({}, 404);
    };
    return { calls, provider: createPayPalProvider({ clientId: "id", clientSecret: "secret", env: "sandbox", fetchImpl }) };
  }
  const placePaypal = async () => {
    const { p, v } = await firstVariant("leather-chelsea-boot", 1);
    return (await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }], { provider: "paypal" }))).body;
  };

  it("creates a PayPal order with exact amounts and an idempotency key, then captures it", async () => {
    const { calls, provider } = fakePayPal();
    __setProviders({ paypal: provider });
    const { order, redirectUrl } = await placePaypal();
    expect(redirectUrl).toBe("https://paypal.test/approve/PP-ORDER-1");
    const create = calls.find((c) => c.url.endsWith("/v2/checkout/orders"));
    const body = JSON.parse(create.init.body);
    expect(body.purchase_units[0].amount).toMatchObject({ value: "189.00", breakdown: { item_total: { value: "189.00" }, shipping: { value: "0.00" } } });
    expect(create.init.headers["PayPal-Request-Id"]).toBe(`order-${order.id}`);
    expect(body.payment_source.paypal.experience_context.return_url).toContain(`order=${order.id}&t=${order.accessToken}`);

    await request(app).post("/api/payments/paypal/capture").send({ orderId: order.id, token: order.accessToken, paypalOrderId: "PP-ORDER-1" }).expect(200);
    expect((await Order.findById(order.id)).status).toBe("paid");
    await request(app).post("/api/payments/paypal/capture").send({ orderId: order.id, token: order.accessToken, paypalOrderId: "PP-ORDER-1" }).expect(200);  // idempotent
    expect(await Email.countDocuments({ kind: "order_confirmation" })).toBe(1);
  });
  it("refuses to mark an order paid when the captured amount differs", async () => {
    __setProviders({ paypal: fakePayPal({ captureAmount: "1.00" }).provider });
    const { order } = await placePaypal();
    await request(app).post("/api/payments/paypal/capture").send({ orderId: order.id, token: order.accessToken, paypalOrderId: "PP-ORDER-1" }).expect(409);
    expect((await Order.findById(order.id)).status).toBe("pending_payment");
  });
  it("rejects a PayPal order id that does not belong to this order", async () => {
    __setProviders({ paypal: fakePayPal().provider });
    const { order } = await placePaypal();
    await request(app).post("/api/payments/paypal/capture").send({ orderId: order.id, token: order.accessToken, paypalOrderId: "SOMEONE-ELSES" }).expect(400);
  });
});

describe("admin: inventory", () => {
  const newProduct = (over = {}) => ({ name: "Test Scarf", category: "accessories", price: 3000, variants: [{ sku: "TS-RED-OS", size: "One Size", color: "Red", colorHex: "#ff0000", stock: 4 }], images: [{ url: "/products/x.jpg", alt: "x" }], ...over });
  it("creates, edits and archives products with a unique slug/SKU", async () => {
    const c = await admin.post("/api/admin/products").send(newProduct()).expect(201);
    expect(c.body.product.slug).toBe("test-scarf");
    await admin.post("/api/admin/products").send(newProduct()).expect(409);                                       // duplicate slug
    await admin.post("/api/admin/products").send(newProduct({ name: "Other", variants: [{ sku: "TS-RED-OS", size: "S", color: "Red", stock: 1 }] })).expect(409);  // duplicate SKU
    await admin.post("/api/admin/products").send(newProduct({ name: "Neg", price: -5 })).expect(422);
    const id = c.body.product.id;
    await admin.delete(`/api/admin/products/${id}`).expect(200);
    expect((await request(app).get("/api/products/test-scarf")).status).toBe(404);
  });
  it("editing a product never clobbers live stock", async () => {
    const id = (await admin.post("/api/admin/products").send(newProduct()).expect(201)).body.product.id;
    await admin.patch(`/api/admin/products/${id}/variants/TS-RED-OS`).send({ delta: -3 }).expect(200);   // a sale happens: 4 -> 1
    const edit = newProduct({ name: "Test Scarf v2", price: 3500 });                                       // admin form still says stock: 4
    const res = await admin.put(`/api/admin/products/${id}`).send(edit).expect(200);
    expect(res.body.product.variants[0].stock).toBe(1);
    expect(res.body.product.price).toBe(3500);
  });
  it("sets or adjusts stock atomically and refuses to go negative", async () => {
    const { p, v } = await firstVariant("everyday-tee", 1);
    const url = `/api/admin/products/${p._id}/variants/${v.sku}`;
    expect((await admin.patch(url).send({ stock: 40 }).expect(200)).body.stock).toBe(40);
    expect((await admin.patch(url).send({ delta: 5 }).expect(200)).body.stock).toBe(45);
    await admin.patch(url).send({ delta: -46 }).expect(409);
    expect(await stockOf(p._id, v.sku)).toBe(45);
    await customer.patch(url).send({ stock: 999 }).expect(403);
  });
  it("lists low-stock products and reports stats", async () => {
    const low = await admin.get("/api/admin/products?status=low").expect(200);
    expect(low.body.items.some((i) => i.slug === "bomber-jacket")).toBe(true);
    const out = await admin.get("/api/admin/products?status=out").expect(200);
    expect(out.body.items.every((i) => i.outVariants > 0)).toBe(true);
    const stats = (await admin.get("/api/admin/stats").expect(200)).body;
    expect(stats.series).toHaveLength(14);
    expect(stats.stock.units).toBeGreaterThan(100);
  });
});

describe("admin: order fulfilment", () => {
  const paidOrder = async () => {
    const { p, v } = await firstVariant("everyday-tee", 1);
    const o = (await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }]))).body.order;
    await request(app).post("/api/payments/mock/complete").send({ orderId: o.id, token: o.accessToken, outcome: "success" });
    return o;
  };
  const act = (id, body) => admin.post(`/api/admin/orders/${id}/action`).send(body);

  it("walks the pipeline, enforces the state machine, and sends shipping notifications", async () => {
    const o = await paidOrder();
    await act(o.id, { action: "deliver" }).expect(409);                         // can't deliver what hasn't shipped
    await act(o.id, { action: "process" }).expect(200);
    await act(o.id, { action: "ship" }).expect(422);                            // tracking details required
    const shipped = await act(o.id, { action: "ship", carrier: "UPS", trackingNumber: "1Z999" }).expect(200);
    expect(shipped.body.order.shipment.trackingNumber).toBe("1Z999");
    const mail = await Email.findOne({ kind: "shipped", orderNumber: o.number });
    expect(mail.to).toBe("shopper@example.com");
    expect(mail.text).toContain("1Z999");
    await act(o.id, { action: "deliver" }).expect(200);
    await act(o.id, { action: "cancel" }).expect(409);                          // too late to cancel
    expect(await Email.countDocuments({ kind: "delivered" })).toBe(1);
    expect((await Order.findById(o.id)).timeline.map((t) => t.status)).toEqual(["pending_payment", "paid", "processing", "shipped", "delivered"]);
  });
  it("cancelling a paid order restocks and flags a refund", async () => {
    const { p, v } = await firstVariant("everyday-tee", 1);
    const before = await stockOf(p._id, v.sku);
    const o = (await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }]))).body.order;
    await request(app).post("/api/payments/mock/complete").send({ orderId: o.id, token: o.accessToken, outcome: "success" });
    const res = await act(o.id, { action: "cancel" }).expect(200);
    expect(res.body.order.status).toBe("cancelled");
    expect(res.body.order.payment.note).toMatch(/refund required/);
    expect(await stockOf(p._id, v.sku)).toBe(before);
  });
  it("filters the pipeline, hides abandoned checkouts by default, and renders a packing slip PDF", async () => {
    const paid = await paidOrder();
    const { p, v } = await firstVariant("dad-cap", 1);
    await request(app).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 1 }]));   // left unpaid
    expect((await admin.get("/api/admin/orders")).body.total).toBe(1);
    expect((await admin.get("/api/admin/orders?status=all")).body.total).toBe(2);
    expect((await admin.get("/api/admin/orders?status=paid")).body.items[0].number).toBe(paid.number);
    expect((await admin.get(`/api/admin/orders?q=${paid.number}`)).body.total).toBe(1);
    const pdf = await admin.get(`/api/admin/orders/${paid.id}/packing-slip`).buffer(true).parse((res, cb) => { const c = []; res.on("data", (d) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); });
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.body.subarray(0, 5).toString()).toBe("%PDF-");
    await customer.get(`/api/admin/orders/${paid.id}/packing-slip`).expect(403);
  });
});

describe("real-time stock updates (Socket.IO)", () => {
  it("pushes stock changes to clients watching that product", async () => {
    const server = http.createServer(createApp());
    const io = new Server(server, { cors: { origin: "*" } });
    io.on("connection", (s) => s.on("watch", (id) => s.join(`product:${id}`)));
    setIo(io);
    await new Promise((r) => server.listen(0, r));
    const client = ioClient(`http://127.0.0.1:${server.address().port}`);
    try {
      const { p, v } = await firstVariant("everyday-tee", 3);
      await new Promise((r) => { client.on("connect", r); });
      client.emit("watch", String(p._id));
      await new Promise((r) => setTimeout(r, 150));
      const got = new Promise((r) => client.once("stock:update", r));
      await request(server).post("/api/orders").send(orderBody([{ productId: String(p._id), sku: v.sku, qty: 2 }])).expect(201);
      expect(await got).toEqual({ productId: String(p._id), sku: v.sku, stock: v.stock - 2 });
      const got2 = new Promise((r) => client.once("stock:update", r));
      await admin.patch(`/api/admin/products/${p._id}/variants/${v.sku}`).send({ stock: 99 });
      expect((await got2).stock).toBe(99);
    } finally { client.close(); io.close(); setIo(null); }
  });
});
