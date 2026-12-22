import type { MetadataRoute } from "next";

import { apiFetch } from "@/lib/api";
import type { Catalog } from "@/lib/types";

export const dynamic = "force-dynamic";
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [{ url: SITE, priority: 1 }, { url: `${SITE}/shop`, priority: 0.9 }];
  try {
    const { items } = await apiFetch<Catalog>("/products?limit=48", { revalidate: 3600 });
    return [...base, ...items.map((p) => ({ url: `${SITE}/products/${p.slug}`, priority: 0.8 }))];
  } catch { return base; }
}
