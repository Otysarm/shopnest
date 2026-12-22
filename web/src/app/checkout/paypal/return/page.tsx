"use client";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { apiFetch } from "@/lib/api";

/** PayPal sends the shopper back here after approval (with ?token=<paypal order id>). We capture the payment server-side. */
function Inner() {
  const sp = useSearchParams(), router = useRouter();
  const orderId = sp.get("order"), t = sp.get("t"), paypalOrderId = sp.get("token");
  const [error, setError] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !orderId || !t || !paypalOrderId) return;
    started.current = true;   // React strict mode runs effects twice in dev; the server is idempotent anyway
    apiFetch("/payments/paypal/capture", { method: "POST", body: { orderId, token: t, paypalOrderId } })
      .then(() => router.replace(`/checkout/success?order=${orderId}&t=${t}`))
      .catch((e: Error) => setError(e.message));
  }, [orderId, t, paypalOrderId, router]);
  if (!orderId || !t || !paypalOrderId) return <p className="py-24 text-center text-muted">Missing PayPal details.</p>;
  return error ? (
    <div className="mx-auto max-w-lg px-4 py-24 text-center"><h1 className="font-display text-3xl font-semibold">We couldn&rsquo;t confirm your PayPal payment</h1><p className="mt-3 text-muted">{error}</p><Link href="/cart" className="btn btn-primary mt-8">Back to my bag</Link></div>
  ) : <div className="py-24 text-center" role="status"><Loader2 aria-hidden className="mx-auto size-10 animate-spin text-muted" /><p className="mt-4 text-muted">Completing your PayPal payment...</p></div>;
}
export default function PayPalReturn() { return <Suspense><Inner /></Suspense>; }
