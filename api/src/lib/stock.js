import { Product } from "../models/Product.js";
import { HttpError } from "./errors.js";
import { emitStock } from "./realtime.js";

/** Atomically take `qty` units of one variant. The $gte guard makes overselling impossible, even
 *  with hundreds of concurrent checkouts: MongoDB applies the check and the decrement as one operation. */
async function takeOne({ productId, sku, qty }) {
  const doc = await Product.findOneAndUpdate(
    { _id: productId, active: true, variants: { $elemMatch: { sku, stock: { $gte: qty } } } },
    { $inc: { "variants.$.stock": -qty } },
    { returnDocument: "after", projection: { variants: { $elemMatch: { sku } } } },
  );
  if (doc) emitStock(productId, sku, doc.variants[0].stock);
  return !!doc;
}

export async function giveBackOne({ productId, sku, qty }) {
  const doc = await Product.findOneAndUpdate(
    { _id: productId, "variants.sku": sku },
    { $inc: { "variants.$.stock": qty } },
    { returnDocument: "after", projection: { variants: { $elemMatch: { sku } } } },
  );
  if (doc) emitStock(productId, sku, doc.variants[0].stock);
}

/** All-or-nothing reservation: if any line cannot be satisfied, everything already taken is returned. */
export async function reserve(lines) {
  const taken = [];
  for (const line of lines) {
    if (await takeOne(line)) taken.push(line);
    else {
      await Promise.all(taken.map(giveBackOne));
      throw new HttpError(409, `Sorry, "${line.name ?? line.sku}" is no longer available in the quantity requested`, { sku: line.sku });
    }
  }
}
export const release = (lines) => Promise.all(lines.map(giveBackOne));
