export type Money = number; // integer cents everywhere

export type Color = { name: string; hex: string };
export type Card = {
  id: string; name: string; slug: string; price: Money; compareAtPrice: Money | null; category: string;
  images: { url: string; alt: string; color?: string }[]; colors: Color[]; inStock: boolean; featured: boolean;
};
export type Variant = { sku: string; size: string; color: string; colorHex: string; stock: number };
export type Product = {
  id: string; name: string; slug: string; description: string; category: string; tags: string[]; price: Money; compareAtPrice: Money | null;
  images: { url: string; alt: string; color?: string }[]; variants: Variant[]; specs: string[]; lowStockThreshold: number; featured: boolean; active: boolean;
};
export type Facet = { value: string; count: number; hex?: string };
export type Catalog = {
  items: Card[]; total: number; page: number; pages: number; limit: number;
  facets: { category: Facet[]; size: Facet[]; color: Facet[]; price: { min: number; max: number } };
};
export type User = { id: string; email: string; name: string; role: "customer" | "admin" };

export type OrderStatus = "pending_payment" | "paid" | "processing" | "shipped" | "delivered" | "cancelled";
export type OrderItem = { productId: string; sku: string; name: string; slug: string; size: string; color: string; image?: string; unitPrice: Money; qty: number };
export type Order = {
  id: string; number: string; status: OrderStatus; email: string; items: OrderItem[];
  shippingAddress: { name: string; line1: string; line2?: string; city: string; state: string; postalCode: string; country: string; phone?: string };
  shippingMethod: "standard" | "express"; totals: { subtotal: Money; shipping: Money; tax: Money; total: Money };
  payment: { provider?: "stripe" | "paypal"; mode?: "live" | "mock"; status?: string; paidAt?: string; note?: string };
  shipment?: { carrier?: string; trackingNumber?: string; shippedAt?: string; deliveredAt?: string };
  timeline: { status: string; note?: string; at: string }[]; createdAt: string; expiresAt?: string; accessToken?: string;
};
export type CartLine = { productId: string; sku: string; name: string; slug: string; size: string; color: string; image?: string; unitPrice: Money; qty: number };
