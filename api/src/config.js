import "dotenv/config";

const env = process.env;
const num = (v, d) => (v === undefined || v === "" ? d : Number(v));

/** Mutable on purpose: tests (and `PAYMENT` tweaks) can patch values at runtime. */
export const config = {
  port: num(env.PORT, 4000),
  mongoUri: env.MONGODB_URI || "mongodb://127.0.0.1:27017/shopnest",
  jwtSecret: env.JWT_SECRET || "dev-only-secret-change-me",
  jwtDays: num(env.JWT_DAYS, 14),
  webUrl: (env.WEB_URL || "http://localhost:3000").replace(/\/$/, ""),
  isProd: env.NODE_ENV === "production",
  // Payments: leave keys empty to run in MOCK mode (a built-in fake gateway page; nothing is charged)
  stripe: { secretKey: env.STRIPE_SECRET_KEY || "", webhookSecret: env.STRIPE_WEBHOOK_SECRET || "" },
  paypal: { clientId: env.PAYPAL_CLIENT_ID || "", clientSecret: env.PAYPAL_CLIENT_SECRET || "", env: env.PAYPAL_ENV || "sandbox" },
  smtpUrl: env.SMTP_URL || "",
  mailFrom: env.MAIL_FROM || "ShopNest <orders@shopnest.test>",
  reservationMinutes: num(env.RESERVATION_MINUTES, 30), // how long unpaid orders hold stock
  freeShippingOver: num(env.FREE_SHIPPING_OVER, 7500),   // cents
  standardShipping: 599,
  expressShipping: 1499,
  currency: "usd",
};
