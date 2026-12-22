import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import ProductCard from "@/components/ProductCard";
import { apiFetch } from "@/lib/api";
import type { Catalog } from "@/lib/types";

export const dynamic = "force-dynamic";   // rendered per request on the server; upstream API calls are cached briefly (see lib/api.ts)

const TILES = [
  { label: "Apparel", href: "/shop?category=apparel", img: "/products/everyday-tee-sage-1.jpg", alt: "Sage green tee" },
  { label: "Shoes", href: "/shop?category=shoes", img: "/products/court-sneaker-white-1.jpg", alt: "White court sneaker" },
  { label: "Accessories", href: "/shop?category=accessories", img: "/products/canvas-tote-natural-1.jpg", alt: "Canvas tote bag" },
];

export default async function Home() {
  const [featured, fresh] = await Promise.all([
    apiFetch<Catalog>("/products?featured=1&limit=4"),
    apiFetch<Catalog>("/products?sort=newest&limit=8"),
  ]);
  return (
    <>
      <section className="bg-sand">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 md:py-20">
          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-accent">Spring / Summer collection</p>
            <h1 className="font-display text-5xl font-semibold leading-[1.02] sm:text-6xl lg:text-7xl">Clothes made to be lived in.</h1>
            <p className="mt-6 max-w-md text-lg text-muted">Honest fabrics, easy shapes and fair prices. Designed in small batches, built to last for years, not seasons.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop?sort=newest" className="btn btn-primary">Shop new arrivals<ArrowRight aria-hidden className="size-4" /></Link>
              <Link href="/shop?sale=1" className="btn btn-outline">View the sale</Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="relative row-span-2 min-h-[380px] overflow-hidden rounded-2xl"><Image src="/products/heavyweight-hoodie-oat-1.jpg" alt="Oat heavyweight hoodie" fill priority sizes="(min-width: 768px) 25vw, 50vw" className="object-cover" /></div>
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl"><Image src="/products/linen-slip-dress-terracotta-1.jpg" alt="Terracotta linen dress" fill priority sizes="(min-width: 768px) 25vw, 50vw" className="object-cover" /></div>
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl"><Image src="/products/bomber-jacket-olive-1.jpg" alt="Olive bomber jacket" fill sizes="(min-width: 768px) 25vw, 50vw" className="object-cover" /></div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6" aria-labelledby="cats">
        <h2 id="cats" className="font-display text-3xl font-semibold">Shop by category</h2>
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {TILES.map((t) => (
            <li key={t.label}><Link href={t.href} className="group relative block aspect-[5/4] overflow-hidden rounded-2xl bg-sand">
              <Image src={t.img} alt={t.alt} fill sizes="(min-width: 640px) 33vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-5 font-display text-2xl font-semibold text-white">{t.label}</span></Link></li>))}
        </ul>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6" aria-labelledby="feat">
        <div className="flex items-end justify-between"><h2 id="feat" className="font-display text-3xl font-semibold">Customer favourites</h2><Link href="/shop" className="text-sm font-semibold underline underline-offset-4">View all</Link></div>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">{featured.items.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 2} />)}</div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6" aria-labelledby="new">
        <h2 id="new" className="font-display text-3xl font-semibold">New arrivals</h2>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">{fresh.items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      </section>
    </>
  );
}
