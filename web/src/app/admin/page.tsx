"use client";
import { AlertTriangle, DollarSign, PackageCheck, ShoppingCart } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/OrderParts";
import { dateTime, money, STATUS_LABEL } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Order } from "@/lib/types";

type Stats = { revenue30d: number; orders30d: number; byStatus: Record<string, number>; stock: { lowVariants: number; outVariants: number; units: number }; series: { day: string; revenue: number; orders: number }[]; recent: Order[] };

function Kpi({ icon: Icon, label, value, sub, tone = "" }: { icon: typeof DollarSign; label: string; value: string; sub?: string; tone?: string }) {
  return <div className="card p-5"><div className="flex items-center justify-between"><p className="text-sm text-muted">{label}</p><Icon aria-hidden className={`size-5 ${tone || "text-muted"}`} /></div><p className="mt-2 font-display text-3xl font-semibold">{value}</p>{sub && <p className="mt-1 text-xs text-muted">{sub}</p>}</div>;
}

export default function Dashboard() {
  const { data: s, loading, error } = useApi<Stats>("/admin/stats");
  if (loading) return <p className="text-muted">Loading dashboard...</p>;
  if (error || !s) return <p className="text-sale">Could not load stats: {error?.message}</p>;
  const max = Math.max(1, ...s.series.map((d) => d.revenue));
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={DollarSign} label="Revenue (30 days)" value={money(s.revenue30d)} sub={`${s.orders30d} paid orders`} />
        <Kpi icon={ShoppingCart} label="New orders to fulfil" value={String(s.byStatus.paid)} sub={`${s.byStatus.processing} processing, ${s.byStatus.shipped} shipped`} tone="text-accent" />
        <Kpi icon={AlertTriangle} label="Low stock variants" value={String(s.stock.lowVariants)} sub={`${s.stock.outVariants} sold out`} tone={s.stock.lowVariants ? "text-warn" : ""} />
        <Kpi icon={PackageCheck} label="Units in stock" value={s.stock.units.toLocaleString()} sub="across all variants" />
      </div>
      <div className="card p-5">
        <h2 className="font-semibold">Revenue, last 14 days</h2>
        <svg role="img" aria-label="Revenue per day for the last 14 days" viewBox="0 0 700 180" className="mt-4 w-full">
          {s.series.map((d, i) => { const h = Math.max(2, (d.revenue / max) * 130), x = 10 + i * 49;
            return <g key={d.day}><rect x={x} y={150 - h} width="34" height={h} rx="5" fill={i === s.series.length - 1 ? "#a8481f" : "#181613"} opacity={d.revenue ? 1 : 0.15}><title>{`${d.day}: ${money(d.revenue)} (${d.orders} orders)`}</title></rect>
              <text x={x + 17} y="170" textAnchor="middle" fontSize="10" fill="#6a655d">{d.day.slice(8)}</text></g>; })}
        </svg>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="card overflow-x-auto">
          <div className="flex items-center justify-between p-5 pb-2"><h2 className="font-semibold">Recent orders</h2><Link href="/admin/orders" className="text-sm font-semibold underline underline-offset-4">Open pipeline</Link></div>
          <table className="w-full"><thead><tr><th className="th">Order</th><th className="th">Customer</th><th className="th">Placed</th><th className="th">Status</th><th className="th text-right">Total</th></tr></thead>
            <tbody className="divide-y divide-line">{s.recent.map((o) => <tr key={o.id}><td className="td font-semibold">{o.number}</td><td className="td">{o.shippingAddress.name}</td><td className="td text-muted">{dateTime(o.createdAt)}</td><td className="td"><StatusBadge status={o.status} /></td><td className="td text-right">{money(o.totals.total)}</td></tr>)}</tbody></table>
        </div>
        <div className="card p-5"><h2 className="font-semibold">Pipeline</h2>
          <ul className="mt-3 space-y-1">{(["paid", "processing", "shipped", "delivered", "cancelled"] as const).map((k) => <li key={k}><Link href={`/admin/orders?status=${k}`} className="flex min-h-10 items-center justify-between rounded-lg px-2 hover:bg-sand"><span className="text-sm">{STATUS_LABEL[k]}</span><span className="font-semibold">{s.byStatus[k]}</span></Link></li>)}</ul>
          <Link href="/admin/products?status=low" className="btn btn-outline btn-sm mt-4 w-full">Review low stock</Link></div>
      </div>
    </div>
  );
}
