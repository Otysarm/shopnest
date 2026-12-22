"use client";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";

import { Thumb, Totals } from "@/components/OrderParts";
import { useCart } from "@/lib/cart";
import { money } from "@/lib/format";
import { useValidatedCart } from "@/lib/validate";

const FREE_AT = 7500;

export default function CartPage() {
  const { lines, setQty, remove, subtotal } = useCart();
  const { validated, loading } = useValidatedCart(lines);
  const issues = new Map(validated?.lines.map((l) => [l.sku, l]) ?? []);
  const blocked = !!validated && !validated.ok;
  const shown = validated?.totals ?? { subtotal, shipping: subtotal >= FREE_AT ? 0 : 599, total: subtotal + (subtotal >= FREE_AT ? 0 : 599) };

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center"><ShoppingBag aria-hidden className="mx-auto size-12 text-muted" />
        <h1 className="mt-5 font-display text-3xl font-semibold">Your bag is empty</h1><p className="mt-2 text-muted">Looks like you haven&rsquo;t added anything yet.</p>
        <Link href="/shop" className="btn btn-primary mt-8">Start shopping</Link></div>);
  }
  const toFree = Math.max(0, FREE_AT - subtotal);
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">Shopping bag</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div>
          <div className="card mb-5 p-4 text-sm">{toFree > 0 ? <p>Add <b>{money(toFree)}</b> more for <b>free shipping</b>.</p> : <p className="font-medium text-sage">You&rsquo;ve unlocked free standard shipping.</p>}
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand"><div className="h-full rounded-full bg-sage transition-all" style={{ width: `${Math.min(100, (subtotal / FREE_AT) * 100)}%` }} /></div></div>
          <ul className="card divide-y divide-line">
            {lines.map((l) => {
              const v = issues.get(l.sku);
              const price = v?.unitPrice ?? l.unitPrice;
              return (
                <li key={l.sku} className="flex gap-4 p-4 sm:p-5">
                  <Link href={`/products/${l.slug}`}><Thumb src={l.image} alt={l.name} size={88} /></Link>
                  <div className="flex flex-1 flex-col">
                    <div className="flex justify-between gap-3"><div><Link href={`/products/${l.slug}`} className="font-medium hover:underline">{l.name}</Link><p className="text-sm text-muted">{l.size} / {l.color}</p></div><p className="font-semibold">{money(price * l.qty)}</p></div>
                    {v?.issue && <p role="alert" className="mt-1 text-sm font-medium text-sale">{v.issue === "sold out" ? "Sorry, this item just sold out." : v.issue === "no longer available" ? "This item is no longer available." : `Only ${v.stock} left - please reduce the quantity.`}</p>}
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="flex items-center rounded-full border border-line" role="group" aria-label={`Quantity for ${l.name}`}>
                        <button type="button" aria-label="Decrease quantity" className="grid size-10 place-items-center disabled:opacity-30" disabled={l.qty <= 1} onClick={() => setQty(l.sku, l.qty - 1)}><Minus aria-hidden className="size-4" /></button>
                        <span className="w-7 text-center text-sm font-semibold">{l.qty}</span>
                        <button type="button" aria-label="Increase quantity" className="grid size-10 place-items-center disabled:opacity-30" disabled={l.qty >= 10} onClick={() => setQty(l.sku, l.qty + 1)}><Plus aria-hidden className="size-4" /></button></div>
                      <button type="button" onClick={() => remove(l.sku)} className="flex min-h-10 items-center gap-1.5 px-2 text-sm text-muted hover:text-ink"><Trash2 aria-hidden className="size-4" />Remove</button>
                    </div>
                  </div>
                </li>);
            })}
          </ul>
        </div>
        <aside className="card h-fit p-5 sm:p-6 lg:sticky lg:top-28" aria-label="Order summary">
          <h2 className="mb-4 font-display text-xl font-semibold">Summary</h2>
          <Totals t={shown} shippingLabel="standard" />
          <p className="mt-2 text-xs text-muted">Taxes calculated at checkout where applicable.</p>
          {blocked ? <button type="button" disabled className="btn btn-primary mt-5 w-full">Fix items to continue</button>
            : <Link href="/checkout" aria-disabled={loading} className="btn btn-accent mt-5 w-full">Proceed to checkout</Link>}
          <Link href="/shop" className="mt-3 block text-center text-sm font-medium underline underline-offset-4">Continue shopping</Link>
        </aside>
      </div>
    </div>
  );
}
