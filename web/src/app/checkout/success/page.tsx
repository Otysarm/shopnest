"use client";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { OrderDetail } from "@/components/OrderParts";
import { apiFetch } from "@/lib/api";
import { useCart } from "@/lib/cart";
import type { Order } from "@/lib/types";

function Inner() {
  const sp = useSearchParams();
  const id = sp.get("order"), t = sp.get("t");
  const { clear } = useCart();
  const [state, setState] = useState<{ order?: Order; error?: string; gaveUp?: boolean }>({});
  const tries = useRef(0);

  // Card payments are confirmed by a webhook, which can land a moment after the shopper returns: poll briefly.
  useEffect(() => {
    if (!id || !t) return;
    let alive = true, timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const { order } = await apiFetch<{ order: Order }>(`/orders/${id}?t=${t}`);
        if (!alive) return;
        if (order.status === "pending_payment" && ++tries.current < 15) { timer = setTimeout(poll, 1500); return; }
        if (order.status !== "pending_payment" && order.status !== "cancelled") clear();
        setState({ order, gaveUp: order.status === "pending_payment" });
      } catch (e) { if (alive) setState({ error: (e as Error).message }); }
    };
    void poll();
    return () => { alive = false; clearTimeout(timer); };
  }, [id, t, clear]);

  if (!id || !t) return <p className="py-24 text-center text-muted">Missing order information.</p>;
  if (state.error) return <div className="py-24 text-center"><XCircle aria-hidden className="mx-auto size-12 text-sale" /><p className="mt-4">{state.error}</p></div>;
  if (!state.order) return <div className="py-24 text-center" role="status"><Loader2 aria-hidden className="mx-auto size-10 animate-spin text-muted" /><p className="mt-4 text-muted">Confirming your payment...</p></div>;
  const o = state.order;
  return (
    <div>
      {o.status === "cancelled" ? (
        <div className="mb-8 text-center"><XCircle aria-hidden className="mx-auto size-12 text-sale" /><h1 className="mt-3 font-display text-3xl font-semibold">Payment not completed</h1><p className="mt-2 text-muted">Your order was cancelled and nothing was charged.</p><Link href="/cart" className="btn btn-primary mt-5">Back to my bag</Link></div>
      ) : state.gaveUp ? (
        <div className="mb-8 text-center"><Loader2 aria-hidden className="mx-auto size-10 text-muted" /><h1 className="mt-3 font-display text-3xl font-semibold">Payment is still processing</h1><p className="mt-2 text-muted">We&rsquo;ll email {o.email} as soon as it&rsquo;s confirmed. You can safely close this page.</p></div>
      ) : (
        <div className="mb-8 text-center"><CheckCircle2 aria-hidden className="mx-auto size-14 text-sage" /><h1 className="mt-3 font-display text-4xl font-semibold">Thank you for your order!</h1><p className="mt-2 text-muted">A confirmation email is on its way to {o.email}.</p></div>
      )}
      <OrderDetail order={o} />
    </div>
  );
}
export default function Success() { return <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6"><Suspense><Inner /></Suspense></div>; }
