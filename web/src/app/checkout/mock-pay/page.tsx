"use client";
import { Lock, ShieldAlert } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { LineList, Totals } from "@/components/OrderParts";
import { ApiError, apiFetch } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { money } from "@/lib/format";
import type { Order } from "@/lib/types";

/** A fake payment-provider page used ONLY when no Stripe/PayPal keys are configured, so the full checkout can be demoed offline. */
function Inner() {
  const sp = useSearchParams(), router = useRouter();
  const id = sp.get("order"), t = sp.get("t"), provider = sp.get("provider") === "paypal" ? "paypal" : "stripe";
  const { data, error } = useApi<{ order: Order }>(id && t ? `/orders/${id}?t=${t}` : null);
  const [busy, setBusy] = useState<"success" | "fail" | null>(null);
  const [err, setErr] = useState("");

  const finish = async (outcome: "success" | "fail") => {
    setBusy(outcome); setErr("");
    try {
      await apiFetch("/payments/mock/complete", { method: "POST", body: { orderId: id, token: t, outcome } });
      router.replace(`/checkout/${outcome === "success" ? "success" : "cancel"}?order=${id}&t=${t}`);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Failed"); setBusy(null); }
  };
  if (error) return <p className="py-24 text-center text-muted">This payment link is invalid or has expired.</p>;
  const o = data?.order;
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        <p><b>Demo payment gateway.</b> No Stripe or PayPal keys are configured, so this stands in for the {provider === "stripe" ? "Stripe Checkout" : "PayPal"} page. Nothing is charged. Add your API keys to the API&rsquo;s <code>.env</code> to switch to the real gateways.</p></div>
      <div className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
        <div className="card p-6"><h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">{provider === "stripe" ? "Pay ShopNest" : "PayPal checkout"}</h2>
          <p className="font-display text-4xl font-semibold">{o ? money(o.totals.total) : "..."}</p>
          {o && <div className="mt-4"><LineList lines={o.items} /><div className="mt-3 border-t border-line pt-3"><Totals t={o.totals} /></div></div>}</div>
        <div className="card p-6">
          {provider === "stripe" ? (<>
            <h2 className="mb-4 font-semibold">Card information</h2>
            <label className="label" htmlFor="cn">Card number</label><input id="cn" className="field mb-3" defaultValue="4242 4242 4242 4242" readOnly />
            <div className="grid grid-cols-2 gap-3"><div><label className="label" htmlFor="ex">Expiry</label><input id="ex" className="field" defaultValue="12 / 34" readOnly /></div><div><label className="label" htmlFor="cv">CVC</label><input id="cv" className="field" defaultValue="123" readOnly /></div></div>
          </>) : (<><h2 className="mb-4 font-semibold">Log in to PayPal</h2><label className="label" htmlFor="pe">Email</label><input id="pe" className="field mb-3" defaultValue={o?.email ?? ""} readOnly /><label className="label" htmlFor="pp">Password</label><input id="pp" type="password" className="field" defaultValue="demo-password" readOnly /></>)}
          {err && <p role="alert" className="mt-4 text-sm text-sale">{err}</p>}
          <button type="button" className="btn btn-primary mt-6 w-full" disabled={!o || !!busy} onClick={() => finish("success")}><Lock aria-hidden className="size-4" />{busy === "success" ? "Processing..." : `Pay ${o ? money(o.totals.total) : ""}`}</button>
          <button type="button" className="btn btn-outline mt-3 w-full" disabled={!o || !!busy} onClick={() => finish("fail")}>Simulate declined payment</button>
        </div>
      </div>
    </div>
  );
}
export default function MockPay() { return <Suspense><Inner /></Suspense>; }
