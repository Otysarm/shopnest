"use client";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";

import { cap } from "@/lib/format";
import type { Catalog } from "@/lib/types";
import { useUrlState } from "@/lib/url";

const SORTS = [["newest", "Newest"], ["price_asc", "Price: low to high"], ["price_desc", "Price: high to low"], ["name", "Name A-Z"]];

export default function FilterPanel({ facets, total, children }: { facets: Catalog["facets"]; total: number; children: React.ReactNode }) {
  const { params, pending, list, toggle, set, push } = useUrlState();
  const [open, setOpen] = useState(false);
  const cats = list("category"), sizes = list("size"), colors = list("color");
  const minP = params.get("minPrice"), maxP = params.get("maxPrice");
  const active = cats.length + sizes.length + colors.length + (minP ? 1 : 0) + (maxP ? 1 : 0) + (params.get("inStock") ? 1 : 0) + (params.get("sale") ? 1 : 0);

  const price = (key: "minPrice" | "maxPrice", dollars: string) => set(key, dollars === "" ? null : String(Math.round(parseFloat(dollars) * 100)));
  const clear = () => push((p) => ["category", "size", "color", "minPrice", "maxPrice", "inStock", "sale"].forEach((k) => p.delete(k)));

  const panel = (
    <div className="space-y-7">
      <fieldset><legend className="mb-2 text-sm font-semibold">Category</legend>
        <div className="space-y-1">{facets.category.map((f) => (
          <label key={f.value} className="flex min-h-9 cursor-pointer items-center justify-between text-sm">
            <span className="flex items-center gap-2.5"><input type="checkbox" className="size-4 accent-[#181613]" checked={cats.includes(f.value)} onChange={() => toggle("category", f.value)} />{cap(f.value)}</span>
            <span className="text-muted">{f.count}</span>
          </label>))}</div></fieldset>

      <fieldset><legend className="mb-2 text-sm font-semibold">Size</legend>
        <div className="flex flex-wrap gap-2">{facets.size.map((f) => (
          <button key={f.value} type="button" className="chip !min-h-9 !px-3 !text-sm" aria-pressed={sizes.includes(f.value)} onClick={() => toggle("size", f.value)} title={`${f.count} products`}>{f.value}</button>))}</div></fieldset>

      <fieldset><legend className="mb-2 text-sm font-semibold">Colour</legend>
        <div className="flex flex-wrap gap-2.5">{facets.color.map((f) => {
          const on = colors.includes(f.value);
          return (
            <button key={f.value} type="button" aria-pressed={on} aria-label={`${f.value} (${f.count})`} title={`${f.value} (${f.count})`} onClick={() => toggle("color", f.value)}
              className="grid size-8 place-items-center rounded-full border border-black/15 ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: f.hex }}>
              {on && <Check aria-hidden className="size-4 text-white mix-blend-difference" />}
            </button>);
        })}</div></fieldset>

      <fieldset><legend className="mb-2 text-sm font-semibold">Price (USD)</legend>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="minp">Minimum price</label>
          <input id="minp" type="number" min={0} inputMode="numeric" placeholder={`${Math.floor(facets.price.min / 100)}`} defaultValue={minP ? Number(minP) / 100 : ""} className="field !min-h-10 text-sm" onBlur={(e) => price("minPrice", e.target.value)} onKeyDown={(e) => e.key === "Enter" && price("minPrice", e.currentTarget.value)} />
          <span aria-hidden>-</span>
          <label className="sr-only" htmlFor="maxp">Maximum price</label>
          <input id="maxp" type="number" min={0} inputMode="numeric" placeholder={`${Math.ceil(facets.price.max / 100)}`} defaultValue={maxP ? Number(maxP) / 100 : ""} className="field !min-h-10 text-sm" onBlur={(e) => price("maxPrice", e.target.value)} onKeyDown={(e) => e.key === "Enter" && price("maxPrice", e.currentTarget.value)} />
        </div></fieldset>

      <div className="space-y-1">
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-[#181613]" checked={!!params.get("inStock")} onChange={(e) => set("inStock", e.target.checked ? "1" : null)} />In stock only</label>
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm"><input type="checkbox" className="size-4 accent-[#181613]" checked={!!params.get("sale")} onChange={(e) => set("sale", e.target.checked ? "1" : null)} />On sale</label>
      </div>
      {active > 0 && <button type="button" onClick={clear} className="text-sm font-medium underline underline-offset-4">Clear all filters ({active})</button>}
    </div>
  );

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <p className="text-sm text-muted" aria-live="polite">{pending ? "Updating..." : `${total} product${total === 1 ? "" : "s"}`}</p>
        <div className="flex items-center gap-3">
          <button type="button" className="btn btn-outline btn-sm lg:hidden" onClick={() => setOpen(true)} aria-haspopup="dialog"><SlidersHorizontal aria-hidden className="size-4" />Filters{active ? ` (${active})` : ""}</button>
          <label className="flex items-center gap-2 text-sm"><span className="text-muted">Sort by</span>
            <select className="field !min-h-10 !w-auto !py-0 text-sm" value={params.get("sort") ?? "newest"} onChange={(e) => set("sort", e.target.value === "newest" ? null : e.target.value)}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
      </div>
      <div className="grid gap-x-10 lg:grid-cols-[230px_1fr]">
        <aside aria-label="Filters" className="hidden lg:block">{panel}</aside>
        <div className={`min-w-0 transition-opacity ${pending ? "opacity-60" : ""}`}>{children}</div>
      </div>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Filters" className="fixed inset-0 z-[80] flex lg:hidden">
          <button type="button" className="flex-1 bg-black/40" aria-label="Close filters" onClick={() => setOpen(false)} />
          <div className="w-[min(88vw,380px)] overflow-y-auto bg-paper p-5">
            <div className="mb-5 flex items-center justify-between"><h2 className="font-display text-xl font-semibold">Filters</h2><button type="button" aria-label="Close" className="grid size-10 place-items-center" onClick={() => setOpen(false)}><X aria-hidden /></button></div>
            {panel}
            <button type="button" className="btn btn-primary mt-8 w-full" onClick={() => setOpen(false)}>Show {total} products</button>
          </div>
        </div>
      )}
    </>
  );
}
