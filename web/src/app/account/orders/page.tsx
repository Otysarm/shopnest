"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { StatusBadge } from "@/components/OrderParts";
import { useAuth } from "@/lib/auth";
import { money, shortDate } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Order } from "@/lib/types";

export default function MyOrders() {
  const { user } = useAuth();
  const router = useRouter();
  useEffect(() => { if (user === null) router.replace("/account?next=/account/orders"); }, [user, router]);
  const { data, loading } = useApi<{ orders: Order[] }>(user ? "/orders" : null);
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">My orders</h1>
      {loading || user === undefined ? <p className="mt-8 text-muted">Loading...</p> : !data?.orders.length ? (
        <div className="card mt-8 p-10 text-center"><p className="text-muted">You haven&rsquo;t placed any orders yet.</p><Link href="/shop" className="btn btn-primary mt-5">Start shopping</Link></div>
      ) : (
        <ul className="mt-8 space-y-3">{data.orders.map((o) => (
          <li key={o.id}><Link href={`/orders/${o.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-5 transition-shadow hover:shadow-md">
            <div><p className="font-semibold">{o.number}</p><p className="text-sm text-muted">{shortDate(o.createdAt)} &middot; {o.items.reduce((s, i) => s + i.qty, 0)} {o.items.reduce((s, i) => s + i.qty, 0) === 1 ? "item" : "items"}</p></div>
            <div className="flex items-center gap-4"><StatusBadge status={o.status} /><span className="font-semibold">{money(o.totals.total)}</span></div></Link></li>))}</ul>)}
    </div>
  );
}
