import { Check, Package, Truck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { dateTime, money, STATUS_LABEL, STATUS_STYLE } from "@/lib/format";
import type { CartLine, Order } from "@/lib/types";

export const StatusBadge = ({ status }: { status: string }) => <span className={`badge ${STATUS_STYLE[status] ?? "bg-neutral-100"}`}>{STATUS_LABEL[status] ?? status}</span>;

export function Thumb({ src, alt, size = 72 }: { src?: string; alt: string; size?: number }) {
  return <div className="relative shrink-0 overflow-hidden rounded-lg bg-sand" style={{ width: size, height: size * 1.25 }}>{src && <Image src={src} alt={alt} fill sizes={`${size}px`} className="object-cover" />}</div>;
}

export function Totals({ t, shippingLabel }: { t: { subtotal: number; shipping: number; total: number }; shippingLabel?: string }) {
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{money(t.subtotal)}</dd></div>
      <div className="flex justify-between"><dt className="text-muted">Shipping{shippingLabel ? ` (${shippingLabel})` : ""}</dt><dd>{t.shipping === 0 ? "Free" : money(t.shipping)}</dd></div>
      <div className="flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>Total</dt><dd>{money(t.total)}</dd></div>
    </dl>
  );
}

export function LineList({ lines }: { lines: (CartLine | Order["items"][number])[] }) {
  return (
    <ul className="divide-y divide-line">
      {lines.map((l) => (
        <li key={l.sku} className="flex gap-3 py-3">
          <Thumb src={l.image} alt={l.name} size={56} />
          <div className="flex-1 text-sm"><p className="font-medium">{l.name}</p><p className="text-muted">{l.size} / {l.color} &middot; Qty {l.qty}</p></div>
          <p className="text-sm font-medium">{money(l.unitPrice * l.qty)}</p>
        </li>))}
    </ul>
  );
}

const STEPS = [["paid", "Order placed", Check], ["processing", "Preparing", Package], ["shipped", "Shipped", Truck], ["delivered", "Delivered", Check]] as const;
const RANK: Record<string, number> = { paid: 0, processing: 1, shipped: 2, delivered: 3 };

export function OrderDetail({ order }: { order: Order }) {
  const cancelled = order.status === "cancelled", rank = RANK[order.status] ?? -1;
  const a = order.shippingAddress;
  return (
    <div className="space-y-6">
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-muted">Order</p><h2 className="font-display text-2xl font-semibold">{order.number}</h2></div><StatusBadge status={order.status} /></div>
        {!cancelled && order.status !== "pending_payment" && (
          <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Order progress">
            {STEPS.map(([key, label, Icon], i) => (
              <li key={key} className="text-center"><div className={`mx-auto grid size-10 place-items-center rounded-full ${i <= rank ? "bg-ink text-white" : "bg-sand text-muted"}`}><Icon aria-hidden className="size-4" /></div>
                <p className={`mt-2 text-xs font-medium ${i <= rank ? "" : "text-muted"}`}>{label}</p></li>))}
          </ol>)}
        {order.shipment?.trackingNumber && (
          <div className="mt-6 rounded-xl bg-sand p-4 text-sm"><p className="font-semibold">Tracking</p><p className="text-muted">{order.shipment.carrier} &middot; <span className="font-mono text-ink">{order.shipment.trackingNumber}</span></p></div>)}
        {cancelled && <p className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-900">This order was cancelled.</p>}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card p-5 sm:p-6"><h3 className="mb-2 font-semibold">Items</h3><LineList lines={order.items} /><div className="mt-3 border-t border-line pt-4"><Totals t={order.totals} /></div></div>
        <div className="space-y-6">
          <div className="card p-5 sm:p-6 text-sm"><h3 className="mb-2 font-semibold">Shipping to</h3><address className="not-italic leading-relaxed text-muted">{a.name}<br />{a.line1}{a.line2 ? <>, {a.line2}</> : null}<br />{a.city}, {a.state} {a.postalCode}<br />{a.country}</address>
            <p className="mt-3 text-muted">Confirmation sent to {order.email}</p></div>
          <div className="card p-5 sm:p-6 text-sm"><h3 className="mb-3 font-semibold">History</h3>
            <ol className="space-y-2.5">{[...order.timeline].reverse().map((t, i) => <li key={i} className="flex justify-between gap-3"><span>{t.note || STATUS_LABEL[t.status]}</span><span className="shrink-0 text-muted">{dateTime(t.at)}</span></li>)}</ol></div>
        </div>
      </div>
      <p className="text-center text-sm"><Link href="/shop" className="font-semibold underline underline-offset-4">Continue shopping</Link></p>
    </div>
  );
}
