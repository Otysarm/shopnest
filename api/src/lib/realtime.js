/** Socket.IO fan-out. Safe to call before the server exists (tests, scripts): it simply does nothing. */
let io = null;
export const setIo = (instance) => { io = instance; };
export const getIo = () => io;

export function emitStock(productId, sku, stock) {
  if (!io) return;
  const payload = { productId: String(productId), sku, stock };
  io.to(`product:${productId}`).emit("stock:update", payload);   // product pages watching this product
  io.to("inventory").emit("stock:update", payload);              // admin inventory table
}
