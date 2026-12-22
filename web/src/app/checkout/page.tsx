"use client";
import { CreditCard, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { LineList, Totals } from "@/components/OrderParts";
import { ApiError, apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { money } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useValidatedCart } from "@/lib/validate";

const COUNTRIES = [["US", "United States"], ["CA", "Canada"], ["GB", "United Kingdom"], ["AU", "Australia"], ["DE", "Germany"], ["FR", "France"], ["ZA", "South Africa"]];

export default function Checkout() {
  const { lines } = useCart();
  const { user } = useAuth();
  const [shippingMethod, setShippingMethod] = useState<"standard" | "express">("standard");
  const [provider, setProvider] = useState<"stripe" | "paypal">("stripe");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { validated, loading } = useValidatedCart(lines, shippingMethod);

  if (lines.length === 0) {
    return <div className="mx-auto max-w-xl px-4 py-24 text-center"><h1 className="font-display text-3xl font-semibold">Your bag is empty</h1><Link href="/shop" className="btn btn-primary mt-8">Start shopping</Link></div>;
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true); setError("");
    try {
      const r = await apiFetch<{ order: Order; redirectUrl: string }>("/orders", { method: "POST", body: {
        items: lines.map((l) => ({ productId: l.productId, sku: l.sku, qty: l.qty })), email: g("email"), shippingMethod, provider,
        shippingAddress: { name: g("name"), line1: g("line1"), line2: g("line2"), city: g("city"), state: g("state"), postalCode: g("postalCode"), country: g("country"), phone: g("phone") },
      } });
      window.location.assign(r.redirectUrl);   // hand off to Stripe Checkout / PayPal (or the demo gateway)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  const totals = validated?.totals;
  // key includes the default value so the input re-mounts with the account details once the signed-in user is known
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div key={`${name}:${props.defaultValue ?? ""}`}><label htmlFor={name} className="label">{label}</label><input id={name} name={name} {...props} className="field" /></div>);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">Checkout</h1>
      <form onSubmit={submit} className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          <section className="card p-5 sm:p-6" aria-labelledby="contact"><h2 id="contact" className="mb-4 font-display text-xl font-semibold">Contact</h2>
            {field("email", "Email", { type: "email", required: true, autoComplete: "email", defaultValue: user?.email ?? "" })}</section>

          <section className="card p-5 sm:p-6" aria-labelledby="ship"><h2 id="ship" className="mb-4 font-display text-xl font-semibold">Shipping address</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">{field("name", "Full name", { required: true, autoComplete: "name", defaultValue: user?.name ?? "" })}</div>
              <div className="sm:col-span-2">{field("line1", "Address", { required: true, autoComplete: "address-line1" })}</div>
              <div className="sm:col-span-2">{field("line2", "Apartment, suite (optional)", { autoComplete: "address-line2" })}</div>
              {field("city", "City", { required: true, autoComplete: "address-level2" })}
              {field("state", "State / province", { required: true, autoComplete: "address-level1" })}
              {field("postalCode", "Postal code", { required: true, autoComplete: "postal-code" })}
              <div><label htmlFor="country" className="label">Country</label><select id="country" name="country" className="field" defaultValue="US" autoComplete="country">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
              <div className="sm:col-span-2">{field("phone", "Phone (optional)", { type: "tel", autoComplete: "tel" })}</div>
            </div></section>

          <section className="card p-5 sm:p-6" aria-labelledby="method"><h2 id="method" className="mb-4 font-display text-xl font-semibold">Shipping method</h2>
            <div className="space-y-2" role="radiogroup">{([["standard", "Standard (3-5 business days)", "Free over $75, otherwise $5.99"], ["express", "Express (1-2 business days)", "$14.99"]] as const).map(([v, t, s]) => (
              <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] p-4 ${shippingMethod === v ? "border-ink bg-sand/60" : "border-line"}`}>
                <input type="radio" name="shipping" className="size-4 accent-[#181613]" checked={shippingMethod === v} onChange={() => setShippingMethod(v)} /><span><span className="block font-medium">{t}</span><span className="text-sm text-muted">{s}</span></span></label>))}</div></section>

          <section className="card p-5 sm:p-6" aria-labelledby="pay"><h2 id="pay" className="mb-1 font-display text-xl font-semibold">Payment</h2>
            <p className="mb-4 flex items-center gap-1.5 text-sm text-muted"><Lock aria-hidden className="size-3.5" />You&rsquo;ll complete payment securely on the provider&rsquo;s page.</p>
            <div className="space-y-2" role="radiogroup">{([["stripe", "Credit or debit card", "Visa, Mastercard, Amex - powered by Stripe"], ["paypal", "PayPal", "Pay with your PayPal balance or linked accounts"]] as const).map(([v, t, s]) => (
              <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] p-4 ${provider === v ? "border-ink bg-sand/60" : "border-line"}`}>
                <input type="radio" name="provider" className="size-4 accent-[#181613]" checked={provider === v} onChange={() => setProvider(v)} />
                <span className="flex-1"><span className="block font-medium">{t}</span><span className="text-sm text-muted">{s}</span></span>
                {v === "stripe" ? <CreditCard aria-hidden className="size-5 text-muted" /> : <span aria-hidden className="text-sm font-extrabold italic text-[#003087]">Pay<span className="text-[#009cde]">Pal</span></span>}</label>))}</div></section>
        </div>

        <aside className="card h-fit p-5 sm:p-6 lg:sticky lg:top-28" aria-label="Order summary">
          <h2 className="mb-2 font-display text-xl font-semibold">Order summary</h2>
          <LineList lines={validated?.lines.filter((l) => l.unitPrice).map((l) => ({ ...l })) ?? lines} />
          <div className="mt-3 border-t border-line pt-4">{totals ? <Totals t={totals} shippingLabel={shippingMethod} /> : <p className="text-sm text-muted">Calculating...</p>}</div>
          {validated && !validated.ok && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">Some items changed. <Link href="/cart" className="font-semibold underline">Review your bag</Link>.</p>}
          {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}
          <button type="submit" className="btn btn-accent mt-5 w-full" disabled={busy || loading || !validated?.ok}>{busy ? "Redirecting to payment..." : `Pay ${totals ? money(totals.total) : ""} with ${provider === "stripe" ? "card" : "PayPal"}`}</button>
          <p className="mt-3 text-center text-xs text-muted">By placing your order you agree to our terms.</p>
        </aside>
      </form>
    </div>
  );
}
