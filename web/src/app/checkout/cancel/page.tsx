"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

import { apiFetch } from "@/lib/api";

function Inner() {
  const sp = useSearchParams();
  const id = sp.get("order"), t = sp.get("t");
  // Release the reserved stock straight away instead of making other shoppers wait for the reservation to expire.
  useEffect(() => { if (id && t) apiFetch(`/orders/${id}/cancel`, { method: "POST", body: { token: t } }).catch(() => {}); }, [id, t]);
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-display text-3xl font-semibold">Payment cancelled</h1>
      <p className="mt-3 text-muted">No problem - you haven&rsquo;t been charged, and your items are still in your bag.</p>
      <div className="mt-8 flex justify-center gap-3"><Link href="/checkout" className="btn btn-primary">Return to checkout</Link><Link href="/shop" className="btn btn-outline">Keep shopping</Link></div>
    </div>
  );
}
export default function Cancel() { return <Suspense><Inner /></Suspense>; }
