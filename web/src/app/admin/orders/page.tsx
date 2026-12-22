"use client";
import { ChevronDown, FileText, PackageCheck, Truck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { LineList, StatusBadge } from "@/components/OrderParts";
import { apiFetch } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Order } from "@/lib/types";

type List = { items: Order[]; total: number; page: number; pages: number };
const FILTERS = [["", "Active"], ["paid", "New"], ["processing", "Processing"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["pending_payment", "Awaiting payment"], ["all", "All"]];
const CARRIERS = ["UPS", "FedEx", "USPS", "DHL"];

function Inner() {
  const sp = useSearchParams(), router = useRouter();
  const status = sp.get("status") ?? "", q = sp.get("q") ?? "", page = sp.get("page") ?? "1";
  const { data, loading, reload } = useApi<List>(`/admin/orders?status=${status}&q=${encodeURIComponent(q)}&page=${page}`);
  const [open, setOpen] = useState<string | null>(null), [shipFor, setShipFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState("");

  // New orders arrive while the admin is working: refresh the pipeline every 20 seconds.
  useEffect(() => { const t = setInterval(reload, 20000); return () => clearInterval(t); }, [reload]);

  const nav = (patch: Record<string, string>) => { const n = new URLSearchParams(sp.toString()); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); n.delete("page"); router.push(`/admin/orders?${n}`); };
  async function act(o: Order, action: string, extra: object = {}) {
    setBusy(o.id + action); setErr("");
    try { await apiFetch(`/admin/orders/${o.id}/action`, { method: "POST", body: { action, ...extra } }); setShipFor(null); reload(); }
    catch (e) { setErr(`${o.number}: ${(e as Error).message}`); }
    setBusy(null);
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-semibold">Order pipeline</h1>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by status">{FILTERS.map(([v, l]) => <button key={v} role="tab" aria-selected={status === v} onClick={() => nav({ status: v })} className={`btn btn-sm ${status === v ? "btn-primary" : "btn-outline"}`}>{l}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); nav({ q: String(new FormData(e.currentTarget).get("q") ?? "") }); }} role="search" className="ml-auto"><label htmlFor="oq" className="sr-only">Search orders</label><input id="oq" name="q" defaultValue={q} placeholder="Order #, email or name" className="field !min-h-10 w-64 text-sm" /></form>
      </div>
      {err && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{err}</p>}
      <p className="text-sm text-muted" aria-live="polite">{loading ? "Loading..." : `${data?.total ?? 0} order${data?.total === 1 ? "" : "s"}`}</p>

      <ul className="space-y-3">
        {data?.items.map((o) => (
          <li key={o.id} className="card">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
                <ChevronDown aria-hidden className={`size-4 shrink-0 transition-transform ${open === o.id ? "rotate-180" : ""}`} />
                <span className="min-w-0"><span className="block font-semibold">{o.number}</span><span className="block truncate text-sm text-muted">{o.shippingAddress.name} &middot; {o.email}</span></span></button>
              <span className="hidden text-sm text-muted sm:block">{dateTime(o.createdAt)}</span>
              <span className="text-sm">{o.items.reduce((s, i) => s + i.qty, 0)} {o.items.reduce((s, i) => s + i.qty, 0) === 1 ? "item" : "items"}</span>
              <span className="w-24 text-right font-semibold">{money(o.totals.total)}</span>
              <StatusBadge status={o.status} />
              <div className="flex flex-wrap items-center gap-2">
                <a href={`/api/admin/orders/${o.id}/packing-slip`} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm"><FileText aria-hidden className="size-4" />Packing slip</a>
                {o.status === "paid" && <button className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => act(o, "process")}><PackageCheck aria-hidden className="size-4" />Start processing</button>}
                {(o.status === "paid" || o.status === "processing") && <button className="btn btn-primary btn-sm" onClick={() => setShipFor(shipFor === o.id ? null : o.id)}><Truck aria-hidden className="size-4" />Mark shipped</button>}
                {o.status === "shipped" && <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => act(o, "deliver")}>Mark delivered</button>}
                {["pending_payment", "paid", "processing"].includes(o.status) && <button className="btn btn-sm text-sale hover:bg-red-50" disabled={!!busy} onClick={() => confirm(`Cancel ${o.number}? Stock will be returned.`) && act(o, "cancel")}>Cancel</button>}
              </div>
            </div>
            {shipFor === o.id && (
              <form className="flex flex-wrap items-end gap-3 border-t border-line bg-sand/60 p-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act(o, "ship", { carrier: f.get("carrier"), trackingNumber: String(f.get("tracking")).trim() }); }}>
                <div><label className="label" htmlFor={`c${o.id}`}>Carrier</label><select id={`c${o.id}`} name="carrier" className="field !min-h-10 w-32">{CARRIERS.map((c) => <option key={c}>{c}</option>)}</select></div>
                <div className="min-w-48 flex-1"><label className="label" htmlFor={`t${o.id}`}>Tracking number</label><input id={`t${o.id}`} name="tracking" required className="field !min-h-10" placeholder="1Z999AA10123456784" /></div>
                <button className="btn btn-primary btn-sm !min-h-10" disabled={!!busy}>Ship &amp; email customer</button></form>)}
            {open === o.id && (
              <div className="grid gap-6 border-t border-line p-4 md:grid-cols-3">
                <div><h3 className="mb-1 text-sm font-semibold">Items</h3><LineList lines={o.items} /></div>
                <div className="text-sm"><h3 className="mb-1 font-semibold">Ship to</h3><address className="not-italic leading-relaxed text-muted">{o.shippingAddress.name}<br />{o.shippingAddress.line1}{o.shippingAddress.line2 ? `, ${o.shippingAddress.line2}` : ""}<br />{o.shippingAddress.city}, {o.shippingAddress.state} {o.shippingAddress.postalCode}<br />{o.shippingAddress.country}</address>
                  <p className="mt-3"><span className="text-muted">Method:</span> {o.shippingMethod}</p><p><span className="text-muted">Payment:</span> {o.payment.provider} ({o.payment.mode}) - {o.payment.status}</p>
                  {o.shipment?.trackingNumber && <p><span className="text-muted">Tracking:</span> {o.shipment.carrier} <span className="font-mono">{o.shipment.trackingNumber}</span></p>}
                  {o.payment.note && <p className="mt-2 rounded bg-amber-50 p-2 text-amber-900">{o.payment.note}</p>}</div>
                <div className="text-sm"><h3 className="mb-1 font-semibold">History</h3><ol className="space-y-1.5">{[...o.timeline].reverse().map((t, i) => <li key={i} className="flex justify-between gap-2"><span>{t.note || t.status}</span><span className="shrink-0 text-muted">{dateTime(t.at)}</span></li>)}</ol></div>
              </div>)}
          </li>))}
        {data && data.items.length === 0 && <li className="card p-10 text-center text-muted">No orders in this view.</li>}
      </ul>
      {data && data.pages > 1 && <div className="flex justify-center gap-2">{Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => <button key={n} className={`size-10 rounded-full text-sm font-semibold ${n === data.page ? "bg-ink text-white" : "hover:bg-sand"}`} onClick={() => { const x = new URLSearchParams(sp.toString()); x.set("page", String(n)); router.push(`/admin/orders?${x}`); }}>{n}</button>)}</div>}
    </div>
  );
}
export default function AdminOrders() { return <Suspense><Inner /></Suspense>; }
