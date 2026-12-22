import mongoose from "mongoose";

import { config } from "./config.js";
import { Product } from "./models/Product.js";
import { Order } from "./models/Order.js";

export async function connectDb(uri = config.mongoUri) {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all([Product.init(), Order.init()]); // make sure indexes exist
  return mongoose.connection;
}
export const disconnectDb = () => mongoose.disconnect();
