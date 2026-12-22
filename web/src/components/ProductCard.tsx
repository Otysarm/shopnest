"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { money } from "@/lib/format";
import type { Card } from "@/lib/types";

export default function ProductCard({ p, priority = false, as: Heading = "h3" }: { p: Card; priority?: boolean; as?: "h2" | "h3" }) {
  const [color, setColor] = useState<string | null>(null);
  const img = p.images.find((i) => i.color === (color ?? p.colors[0]?.name)) ?? p.images[0];
  const sale = p.compareAtPrice && p.compareAtPrice > p.price;
  return (
    <article className="group">
      <Link href={`/products/${p.slug}`} className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-sand" aria-label={p.name}>
        {img && <Image src={img.url} alt={img.alt || p.name} fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" priority={priority} className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
        {sale && <span className="badge absolute left-3 top-3 bg-sale text-white">SALE</span>}
        {!p.inStock && <span className="badge absolute left-3 top-3 bg-ink text-white">SOLD OUT</span>}
      </Link>
      <div className="mt-3 flex items-center gap-1.5" role="group" aria-label={`${p.name} colours`}>
        {p.colors.map((c) => (
          <button key={c.name} type="button" aria-label={c.name} aria-pressed={(color ?? p.colors[0]?.name) === c.name} onClick={() => setColor(c.name)} onMouseEnter={() => setColor(c.name)}
            className="grid size-6 place-items-center rounded-full ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-ink">
            <span className="size-4 rounded-full border border-black/15" style={{ background: c.hex }} />
          </button>
        ))}
      </div>
      <Heading className="mt-1.5 text-[15px] font-medium leading-snug"><Link href={`/products/${p.slug}`} className="hover:underline underline-offset-4">{p.name}</Link></Heading>
      <p className="mt-0.5 text-[15px]">
        <span className={sale ? "font-semibold text-sale" : ""}>{money(p.price)}</span>
        {sale && <span className="ml-2 text-muted line-through">{money(p.compareAtPrice!)}</span>}
      </p>
    </article>
  );
}
