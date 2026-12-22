import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ProductCard from "@/components/ProductCard";
import ProductView from "@/components/ProductView";
import { ApiError, apiFetch } from "@/lib/api";
import type { Card, Product } from "@/lib/types";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function load(slug: string) {
  try { return await apiFetch<{ product: Product; related: Card[] }>(`/products/${encodeURIComponent(slug)}`); }
  catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).slug);
  if (!data) return { title: "Product not found" };
  const p = data.product;
  return {
    title: p.name, description: p.description.slice(0, 155), alternates: { canonical: `/products/${p.slug}` },
    openGraph: { title: p.name, description: p.description.slice(0, 155), type: "website", images: p.images[0] ? [{ url: p.images[0].url, width: 800, height: 1000 }] : [] },
  };
}

export default async function ProductPage({ params }: Props) {
  const data = await load((await params).slug);
  if (!data) notFound();
  const { product: p, related } = data;
  const total = p.variants.reduce((s, v) => s + v.stock, 0);
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description, category: p.category,
    image: p.images.slice(0, 3).map((i) => `${SITE}${i.url}`), sku: p.variants[0]?.sku,
    offers: { "@type": "AggregateOffer", priceCurrency: "USD", lowPrice: (p.price / 100).toFixed(2), highPrice: (p.price / 100).toFixed(2), offerCount: p.variants.length,
      availability: total > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: `${SITE}/products/${p.slug}` },
  };
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted"><a href="/shop" className="hover:underline">Shop</a> / <a href={`/shop?category=${p.category}`} className="capitalize hover:underline">{p.category}</a> / <span className="text-ink">{p.name}</span></nav>
      <ProductView product={p} />
      {related.length > 0 && (
        <section className="mt-20" aria-labelledby="rel"><h2 id="rel" className="font-display text-3xl font-semibold">You might also like</h2>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div></section>)}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </div>
  );
}
