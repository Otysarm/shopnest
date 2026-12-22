import type { Metadata } from "next";
import Link from "next/link";

import FilterPanel from "@/components/FilterPanel";
import Pagination from "@/components/Pagination";
import ProductCard from "@/components/ProductCard";
import { apiFetch } from "@/lib/api";
import { cap } from "@/lib/format";
import type { Catalog } from "@/lib/types";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const KEYS = ["q", "category", "size", "color", "minPrice", "maxPrice", "inStock", "sale", "sort", "page"];

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const cat = one(sp.category), q = one(sp.q);
  const title = q ? `Search: ${q}` : cat && !cat.includes(",") ? cap(cat) : "Shop all";
  return { title, description: `Browse ${title.toLowerCase()} at ShopNest.`, alternates: { canonical: "/shop" + (cat && !cat.includes(",") && !q ? `?category=${cat}` : "") } };
}

export default async function Shop({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const params: Record<string, string | undefined> = Object.fromEntries(KEYS.map((k) => [k, one(sp[k])]));
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
  qs.set("limit", "12");
  const data = await apiFetch<Catalog>(`/products?${qs}`);
  const heading = params.q ? `Results for “${params.q}”` : params.sale ? "Sale" : "Shop all";

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">{heading}</h1>
      <div className="mt-8">
        <FilterPanel facets={data.facets} total={data.total}>
          {data.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line py-20 text-center">
              <p className="font-display text-2xl font-semibold">Nothing matches those filters</p>
              <p className="mt-2 text-muted">Try removing a filter or searching for something else.</p>
              <Link href="/shop" className="btn btn-primary mt-6">Clear all filters</Link>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-9 xl:grid-cols-3">{data.items.map((p, i) => <li key={p.id}><ProductCard p={p} priority={i < 3} as="h2" /></li>)}</ul>
          )}
          <Pagination page={data.page} pages={data.pages} params={params} />
        </FilterPanel>
      </div>
    </div>
  );
}
