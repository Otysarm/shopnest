"use client";
import { ChevronDown, Minus, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState } from "react";

import { apiFetch } from "@/lib/api";
import { money } from "@/lib/format";
import { useApi, useStockStream } from "@/lib/hooks";
import type { Product } from "@/lib/types";

type Row = Product & { totalStock: number; lowVariants: number; outVariants: number };
type List = { items: Row[]; total: number; page: number; pages: number };
const GRID = "grid grid-cols-[minmax(0,2.6fr)_1fr_90px_80px_1.5fr_auto] items-center";
const TABS = [["all", "All"], ["low", "Low stock"], ["out", "Has sold-out variants"], ["archived", "Archived"]];

function Inner() {
  const sp = useSearchParams(), router = useRouter();
  const status = sp.get("status") ?? "all", q = sp.get("q") ?? "", page = sp.get("page") ?? "1";
  const { data, loading, reload } = useApi<List>(`/admin/products?status=${status}&q=${encodeURIComponent(q)}&page=${page}`);
  const [open, setOpen] = useState<string | null>(null);
  const [live, setLive] = useState<Record<string, number>>({});          // stock numbers pushed over the socket
  const [flash, setFlash] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const onStock = useCallback((u: { sku: string; stock: number }) => { setLive((l) => ({ ...l, [u.sku]: u.stock })); setFlash(u.sku); setTimeout(() => setFlash((f) => (f === u.sku ? null : f)), 1400); }, []);
  useStockStream({ inventory: true }, onStock);

  const nav = (patch: Record<string, string>) => { const n = new URLSearchParams(sp.toString()); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); n.delete("page"); router.push(`/admin/products?${n}`); };
  const patch = async (p: Row, sku: string, body: { stock?: number; delta?: number }) => {
    setErr("");
    try { const r = await apiFetch<{ stock: number }>(`/admin/products/${p.id}/variants/${encodeURIComponent(sku)}`, { method: "PATCH", body }); setLive((l) => ({ ...l, [sku]: r.stock })); }
    catch (e) { setErr((e as Error).message); }
  };
  const stockOf = (v: { sku: string; stock: number }) => live[v.sku] ?? v.stock;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-3xl font-semibold">Inventory</h1><Link href="/admin/products/new" className="btn btn-primary btn-sm"><Plus aria-hidden className="size-4" />Add product</Link></div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist">{TABS.map(([v, l]) => <button key={v} role="tab" aria-selected={status === v} onClick={() => nav({ status: v })} className={`btn btn-sm ${status === v ? "btn-primary" : "btn-outline"}`}>{l}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); nav({ q: String(new FormData(e.currentTarget).get("q") ?? "") }); }} role="search" className="ml-auto"><label htmlFor="pq" className="sr-only">Search products or SKU</label><input id="pq" name="q" defaultValue={q} placeholder="Search name or SKU" className="field !min-h-10 w-64 text-sm" /></form>
      </div>
      {err && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{err}</p>}
      <div className="card overflow-hidden">
        <div aria-hidden className={`${GRID} border-b border-line bg-white`}><span className="th">Product</span><span className="th">Category</span><span className="th text-right">Price</span><span className="th text-right">In stock</span><span className="th">Alerts</span><span /></div>
        {loading && <p className="p-5 text-sm text-muted">Loading...</p>}
        <ul className="divide-y divide-line">
          {data?.items.map((p) => {
            const total = p.variants.reduce((s, v) => s + stockOf(v), 0);
            const low = p.variants.filter((v) => stockOf(v) > 0 && stockOf(v) <= p.lowStockThreshold).length, out = p.variants.filter((v) => stockOf(v) === 0).length;
            return (
              <li key={p.id}>
                <div className={`${GRID} py-2`}>
                  <div className="flex min-w-0 items-center gap-3 px-3.5"><div className="relative h-14 w-11 shrink-0 overflow-hidden rounded bg-sand">{p.images[0] && <Image src={p.images[0].url} alt="" fill sizes="44px" className="object-cover" />}</div>
                    <div className="min-w-0"><p className="truncate font-medium">{p.name}</p><p className="text-xs text-muted">{p.variants.length} variants{!p.active && " - archived"}</p></div></div>
                  <p className="px-3.5 text-sm capitalize">{p.category}</p>
                  <p className="px-3.5 text-right text-sm">{money(p.price)}</p>
                  <p className="px-3.5 text-right text-sm font-semibold">{total}<span className="sr-only"> in stock</span></p>
                  <div className="flex flex-wrap gap-1.5 px-3.5">{low > 0 && <span className="badge bg-amber-100 text-amber-900">{low} low</span>}{out > 0 && <span className="badge bg-red-100 text-red-800">{out} sold out</span>}{low + out === 0 && <span className="badge bg-emerald-100 text-emerald-800">Healthy</span>}</div>
                  <div className="flex items-center gap-1 pr-3"><Link href={`/admin/products/${p.id}`} className="btn btn-outline btn-sm">Edit</Link>
                    <button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-sand" aria-expanded={open === p.id} aria-label={`Adjust stock for ${p.name}`} onClick={() => setOpen(open === p.id ? null : p.id)}><ChevronDown aria-hidden className={`size-4 transition-transform ${open === p.id ? "rotate-180" : ""}`} /></button></div>
                </div>
                {open === p.id && (
                  <div className="border-t border-line bg-sand/50 p-4"><p className="mb-3 text-xs text-muted">Changes save instantly and update every open product page in real time.</p>
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{p.variants.map((v) => { const s = stockOf(v); return (
                      <div key={v.sku} className={`flex items-center justify-between gap-2 rounded-lg border bg-white p-2.5 ${flash === v.sku ? "border-accent" : "border-line"}`}>
                        <div className="min-w-0"><p className="truncate text-sm font-medium"><span aria-hidden className="mr-1.5 inline-block size-3 rounded-full border border-black/15 align-middle" style={{ background: v.colorHex }} />{v.color} / {v.size}</p><p className="font-mono text-[11px] text-muted">{v.sku}</p></div>
                        <div className="flex items-center gap-1">
                          <button type="button" aria-label={`Remove one ${v.sku}`} className="grid size-8 place-items-center rounded-md border border-line disabled:opacity-30" disabled={s === 0} onClick={() => patch(p, v.sku, { delta: -1 })}><Minus aria-hidden className="size-3.5" /></button>
                          <input aria-label={`Stock for ${v.sku}`} type="number" min={0} key={`${v.sku}-${s}`} defaultValue={s} onBlur={(e) => { const n = parseInt(e.target.value, 10); if (!Number.isNaN(n) && n !== s) patch(p, v.sku, { stock: n }); }}
                            className={`h-8 w-16 rounded-md border text-center text-sm font-semibold ${s === 0 ? "border-red-300 text-sale" : s <= p.lowStockThreshold ? "border-amber-300 text-warn" : "border-line"}`} />
                          <button type="button" aria-label={`Add one ${v.sku}`} className="grid size-8 place-items-center rounded-md border border-line" onClick={() => patch(p, v.sku, { delta: 1 })}><Plus aria-hidden className="size-3.5" /></button></div></div>); })}</div></div>)}
              </li>);
          })}
          {data && data.items.length === 0 && <li className="p-10 text-center text-sm text-muted">No products match.</li>}
        </ul>
      </div>
      {data && data.pages > 1 && <div className="flex justify-center gap-2">{Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => <button key={n} className={`size-10 rounded-full text-sm font-semibold ${n === data.page ? "bg-ink text-white" : "hover:bg-sand"}`} onClick={() => { const x = new URLSearchParams(sp.toString()); x.set("page", String(n)); router.push(`/admin/products?${x}`); }}>{n}</button>)}</div>}
      <button type="button" className="sr-only" onClick={reload}>Refresh</button>
    </div>
  );
}
export default function AdminProducts() { return <Suspense><Inner /></Suspense>; }
