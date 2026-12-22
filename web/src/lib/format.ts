export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
export const shortDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
export const dateTime = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Awaiting payment", paid: "New", processing: "Processing", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled",
};
export const STATUS_STYLE: Record<string, string> = {
  pending_payment: "bg-neutral-100 text-neutral-600", paid: "bg-blue-100 text-blue-800", processing: "bg-amber-100 text-amber-900",
  shipped: "bg-violet-100 text-violet-800", delivered: "bg-emerald-100 text-emerald-800", cancelled: "bg-red-100 text-red-800",
};
