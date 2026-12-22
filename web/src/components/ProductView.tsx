"use client";
import { Minus, Plus, Truck } from "lucide-react";
import Image from "next/image";
import { useCallback, useMemo, useState } from "react";

import { useCart } from "@/lib/cart";
import { money } from "@/lib/format";
import { useStockStream } from "@/lib/hooks";
import { useToast } from "@/lib/toast";
import type { Product } from "@/lib/types";

export default function ProductView({ product }: { product: Product }) {
  const { add, lines } = useCart();
  const toast = useToast();
  const colors = useMemo(() => [...new Map(product.variants.map((v) => [v.color, v.colorHex])).entries()].map(([name, hex]) => ({ name, hex })), [product.variants]);
  const sizes = useMemo(() => [...new Set(product.variants.map((v) => v.size))], [product.variants]);

  // Live inventory: starts from the server-rendered numbers and is updated by Socket.IO as other shoppers buy / admins restock.
  const [stock, setStock] = useState<Record<string, number>>(() => Object.fromEntries(product.variants.map((v) => [v.sku, v.stock])));
  const [flash, setFlash] = useState<string | null>(null);
  const onStock = useCallback((u: { productId: string; sku: string; stock: number }) => {
    setStock((s) => ({ ...s, [u.sku]: u.stock }));
    setFlash(u.sku);
    setTimeout(() => setFlash((f) => (f === u.sku ? null : f)), 1500);
  }, []);
  useStockStream({ productId: product.id }, onStock);

  const [color, setColor] = useState(colors.find((c) => product.variants.some((v) => v.color === c.name && stock[v.sku] > 0))?.name ?? colors[0].name);
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);

  const variant = size ? product.variants.find((v) => v.color === color && v.size === size) : undefined;
  const left = variant ? stock[variant.sku] : undefined;
  const inCart = variant ? lines.find((l) => l.sku === variant.sku)?.qty ?? 0 : 0;
  const maxAdd = left === undefined ? 10 : Math.max(0, Math.min(10 - inCart, left - inCart));
  const gallery = product.images.filter((i) => i.color === color);
  const hero = gallery[imgIdx] ?? gallery[0] ?? product.images[0];
  const sale = product.compareAtPrice && product.compareAtPrice > product.price;
  const lowAt = product.lowStockThreshold;

  const addToBag = () => {
    if (!variant || maxAdd < 1) return;
    add({ productId: product.id, sku: variant.sku, name: product.name, slug: product.slug, size: variant.size, color: variant.color, image: product.images.find((i) => i.color === color)?.url, unitPrice: product.price, qty: Math.min(qty, maxAdd) });
    toast(`${product.name} added to your bag`);
    setQty(1);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
      <div>
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-sand">
          {hero && <Image key={hero.url} src={hero.url} alt={hero.alt || product.name} fill priority sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover" />}
        </div>
        {gallery.length > 1 && (
          <div className="mt-3 flex gap-3" role="group" aria-label="Product images">
            {gallery.map((g, i) => (
              <button key={g.url} type="button" aria-label={`View image ${i + 1}`} aria-pressed={g.url === hero?.url} onClick={() => setImgIdx(i)}
                className="relative size-20 overflow-hidden rounded-lg border-2 border-transparent bg-sand aria-pressed:border-ink"><Image src={g.url} alt="" fill sizes="80px" className="object-cover" /></button>))}
          </div>)}
      </div>

      <div className="lg:pt-4">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">{product.category}</p>
        <h1 className="mt-2 font-display text-4xl font-semibold leading-tight">{product.name}</h1>
        <p className="mt-3 text-2xl">
          <span className={sale ? "font-semibold text-sale" : ""}>{money(product.price)}</span>
          {sale && <span className="ml-3 text-lg text-muted line-through">{money(product.compareAtPrice!)}</span>}
        </p>
        <p className="mt-5 leading-relaxed text-muted">{product.description}</p>

        <fieldset className="mt-7"><legend className="label">Colour: <span className="font-normal text-muted">{color}</span></legend>
          <div className="flex gap-3">{colors.map((c) => {
            const any = product.variants.some((v) => v.color === c.name && stock[v.sku] > 0);
            return <button key={c.name} type="button" role="radio" aria-checked={color === c.name} aria-label={`${c.name}${any ? "" : " (sold out)"}`} onClick={() => { setColor(c.name); setImgIdx(0); }}
              className={`grid size-10 place-items-center rounded-full ring-offset-2 ${color === c.name ? "ring-2 ring-ink" : ""} ${any ? "" : "opacity-40"}`}><span className="size-7 rounded-full border border-black/15" style={{ background: c.hex }} /></button>;
          })}</div></fieldset>

        <fieldset className="mt-6"><legend className="label">Size</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">{sizes.map((s) => {
            const v = product.variants.find((x) => x.color === color && x.size === s);
            const out = !v || stock[v.sku] === 0;
            return <button key={s} type="button" role="radio" aria-checked={size === s} disabled={out} onClick={() => { setSize(s); setQty(1); }} className="chip min-w-12 justify-center">{s}</button>;
          })}</div></fieldset>

        <div className="mt-5 min-h-7" aria-live="polite">
          {!variant ? <p className="text-sm text-muted">Select a size to see availability.</p>
            : left === 0 ? <p className="text-sm font-semibold text-sale">Sold out in this size</p>
            : left! <= lowAt ? <p className={`text-sm font-semibold text-warn ${flash === variant.sku ? "animate-pulse" : ""}`}>Only {left} left - order soon</p>
            : <p className={`text-sm font-semibold text-sage ${flash === variant.sku ? "animate-pulse" : ""}`}>In stock</p>}
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />Stock levels update live</p>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <div className="flex items-center rounded-full border-[1.5px] border-ink" role="group" aria-label="Quantity">
            <button type="button" aria-label="Decrease quantity" className="grid size-11 place-items-center" onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus aria-hidden className="size-4" /></button>
            <span className="w-8 text-center font-semibold" aria-live="polite">{qty}</span>
            <button type="button" aria-label="Increase quantity" className="grid size-11 place-items-center disabled:opacity-30" disabled={qty >= maxAdd} onClick={() => setQty((q) => Math.min(maxAdd, q + 1))}><Plus aria-hidden className="size-4" /></button>
          </div>
          <button type="button" className="btn btn-primary flex-1" disabled={!variant || maxAdd < 1} onClick={addToBag}>
            {!variant ? "Select a size" : left === 0 ? "Sold out" : maxAdd < 1 ? "Max quantity in bag" : "Add to bag"}
          </button>
        </div>

        <div className="mt-8 divide-y divide-line border-y border-line">
          <details className="group py-4" open><summary className="flex min-h-9 cursor-pointer list-none items-center justify-between font-semibold">Details &amp; care<Plus aria-hidden className="size-4 transition-transform group-open:rotate-45" /></summary>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">{product.specs.map((s) => <li key={s}>{s}</li>)}</ul></details>
          <details className="group py-4"><summary className="flex min-h-9 cursor-pointer list-none items-center justify-between font-semibold">Shipping &amp; returns<Plus aria-hidden className="size-4 transition-transform group-open:rotate-45" /></summary>
            <p className="mt-3 flex gap-2 text-sm text-muted"><Truck aria-hidden className="mt-0.5 size-4 shrink-0" />Free standard shipping over $75 (3-5 business days). Express shipping $14.99. Free returns within 30 days.</p></details>
        </div>
      </div>
    </div>
  );
}
