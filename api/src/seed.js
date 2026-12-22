/** Resets the database with the demo catalog, an admin, a customer and a few sample orders.   npm run seed */
import bcrypt from "bcryptjs";

import catalog from "./catalog-data.json" with { type: "json" };
import { connectDb, disconnectDb } from "./db.js";
import { applyAction, markPaid, placeOrder } from "./lib/orders.js";
import { Counter, Email, WebhookEvent } from "./models/Misc.js";
import { Order } from "./models/Order.js";
import { Product } from "./models/Product.js";
import { User } from "./models/User.js";

export async function seed({ withOrders = true, quiet = false } = {}) {
  await Promise.all([Product.deleteMany({}), User.deleteMany({}), Order.deleteMany({}), Counter.deleteMany({}), Email.deleteMany({}), WebhookEvent.deleteMany({})]);
  await Product.insertMany(catalog);
  const hash = (p) => bcrypt.hash(p, 10);
  const admin = await User.create({ email: "admin@shopnest.test", name: "Ada Admin", role: "admin", passwordHash: await hash("Admin123!") });
  const customer = await User.create({ email: "customer@shopnest.test", name: "Casey Customer", passwordHash: await hash("Customer123!") });

  if (withOrders) {
    const pick = async (slug, n = 0) => {
      const p = await Product.findOne({ slug });
      const v = p.variants.filter((x) => x.stock > 3)[n];
      return { productId: String(p._id), sku: v.sku, qty: 1 + (n % 2) };
    };
    const addr = (name) => ({ name, line1: "12 Market Street", line2: "", city: "Portland", state: "OR", postalCode: "97201", country: "US", phone: "" });
    const make = async (user, email, name, slugs, provider, finalize) => {
      const items = []; for (const [i, s] of slugs.entries()) items.push(await pick(s, i));
      const { order } = await placeOrder({ user, input: { items, email, shippingAddress: addr(name), shippingMethod: "standard", provider } });
      if (finalize) await markPaid(order._id);
      if (finalize === "processing") await applyAction(order._id, "process");
      if (finalize === "shipped") { await applyAction(order._id, "process"); await applyAction(order._id, "ship", { carrier: "UPS", trackingNumber: "1Z999AA10123456784" }); }
      if (finalize === "delivered") { await applyAction(order._id, "ship", { carrier: "FedEx", trackingNumber: "794644790138" }); await applyAction(order._id, "deliver"); }
    };
    await make(customer, customer.email, customer.name, ["everyday-tee", "court-sneaker"], "stripe", "delivered");
    await make(customer, customer.email, customer.name, ["heavyweight-hoodie"], "paypal", "shipped");
    await make(null, "mia@example.com", "Mia Torres", ["linen-slip-dress", "canvas-tote"], "stripe", "processing");
    await make(null, "leo@example.com", "Leo Park", ["bomber-jacket"], "paypal", "paid");
    await make(null, "nora@example.com", "Nora Quinn", ["merino-crewneck", "leather-belt"], "stripe", "paid");
    await make(null, "sam@example.com", "Sam Ortiz", ["dad-cap", "pleated-shorts"], "stripe", "paid");
  }
  if (withOrders) {   // backdate: orders spread over the last ~12 days (bypasses mongoose timestamps on purpose)
    const days = [12, 9, 7, 4, 2, 0];
    const orders = await Order.find().sort({ createdAt: 1 });
    for (const [i, o] of orders.entries()) {
      const when = new Date(Date.now() - (days[i] ?? 0) * 86400_000 - i * 3_600_000);
      await Order.collection.updateOne({ _id: o._id }, { $set: { createdAt: when, "payment.paidAt": when, "timeline.0.at": when } });
    }
  }
  if (!quiet) console.log(`Seeded ${catalog.length} products. Admin: ${admin.email} / Admin123!   Customer: ${customer.email} / Customer123!`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await connectDb();
  await seed();
  await disconnectDb();
}
