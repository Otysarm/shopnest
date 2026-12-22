import http from "node:http";

import { Server } from "socket.io";

import { createApp } from "./app.js";
import { config } from "./config.js";
import { connectDb } from "./db.js";
import { expireStaleOrders } from "./lib/orders.js";
import { setIo } from "./lib/realtime.js";

await connectDb();
const server = http.createServer(createApp());

// Real-time stock: clients "watch" a product (or the admin "inventory" room) and receive stock:update events.
const io = new Server(server, { cors: { origin: [config.webUrl], credentials: true } });
io.on("connection", (socket) => {
  socket.on("watch", (productId) => typeof productId === "string" && productId.length === 24 && socket.join(`product:${productId}`));
  socket.on("unwatch", (productId) => socket.leave(`product:${productId}`));
  socket.on("watch:inventory", () => socket.join("inventory"));
});
setIo(io);

// Unpaid orders hold stock for RESERVATION_MINUTES, then it returns to the shelf.
setInterval(() => expireStaleOrders().then((n) => n && console.log(`[sweeper] expired ${n} unpaid order(s)`)).catch((e) => console.error("[sweeper]", e.message)), 60_000).unref();

server.listen(config.port, () => console.log(`ShopNest API listening on :${config.port}  (payments: stripe=${config.stripe.secretKey ? "live" : "mock"}, paypal=${config.paypal.clientId ? "live" : "mock"})`));
