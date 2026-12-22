"use client";
import { Menu, Search, ShoppingBag, User, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";

const NAV = [
  { href: "/shop?sort=newest", label: "New in" },
  { href: "/shop?category=apparel", label: "Apparel" },
  { href: "/shop?category=shoes", label: "Shoes" },
  { href: "/shop?category=accessories", label: "Accessories" },
  { href: "/shop?sale=1", label: "Sale", accent: true },
];

export default function Header() {
  const { count } = useCart();
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const submit = (e: React.FormEvent) => { e.preventDefault(); router.push(q.trim() ? `/shop?q=${encodeURIComponent(q.trim())}` : "/shop"); setOpen(false); };

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/95 backdrop-blur">
      <p className="bg-ink px-4 py-2 text-center text-xs font-medium tracking-wide text-white">Free standard shipping on orders over $75 &middot; 30-day returns</p>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <button type="button" className="grid size-11 place-items-center lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
        <Link href="/" className="font-display text-2xl font-semibold tracking-tight">ShopNest</Link>
        <nav aria-label="Main" className="ml-6 hidden items-center gap-6 lg:flex">
          {NAV.map((n) => <Link key={n.label} href={n.href} className={`text-sm font-medium hover:underline underline-offset-4 ${n.accent ? "text-sale" : ""}`}>{n.label}</Link>)}
        </nav>
        <form onSubmit={submit} role="search" className="ml-auto hidden md:block">
          <label htmlFor="site-search" className="sr-only">Search products</label>
          <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input id="site-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="field !min-h-10 w-56 !pl-9 text-sm" /></div>
        </form>
        <div className="ml-auto flex items-center md:ml-0">
          <Link href={user ? (user.role === "admin" ? "/admin" : "/account/orders") : "/account"} className="grid size-11 place-items-center" aria-label={user ? "My account" : "Sign in"}><User aria-hidden className="size-5" /></Link>
          <Link href="/cart" className="relative grid size-11 place-items-center" aria-label={`Bag, ${count} item${count === 1 ? "" : "s"}`}>
            <ShoppingBag aria-hidden className="size-5" />
            {count > 0 && <span className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold leading-5 text-white">{count}</span>}
          </Link>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="border-t border-line bg-paper px-4 pb-4 lg:hidden">
          <form onSubmit={submit} role="search" className="py-3"><label htmlFor="m-search" className="sr-only">Search products</label><input id="m-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="field" /></form>
          {NAV.map((n) => <Link key={n.label} href={n.href} onClick={() => setOpen(false)} className={`block py-3 text-lg font-medium ${n.accent ? "text-sale" : ""}`}>{n.label}</Link>)}
        </nav>
      )}
    </header>
  );
}
