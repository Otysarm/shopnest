"use client";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ApiError, apiFetch } from "@/lib/api";
import type { Product, Variant } from "@/lib/types";

type Img = { url: string; alt: string; color?: string };
const blank = (): Product => ({ id: "", name: "", slug: "", description: "", category: "apparel", tags: [], price: 0, compareAtPrice: null, images: [], variants: [], specs: [], lowStockThreshold: 5, featured: false, active: true });

const L = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => <div><label htmlFor={id} className="label">{label}</label>{children}</div>;

export default function ProductForm({ initial }: { initial?: Product }) {
  const router = useRouter();
  const [p, setP] = useState<Product>(initial ?? blank());
  const [price, setPrice] = useState(initial ? String(initial.price / 100) : "");
  const [compare, setCompare] = useState(initial?.compareAtPrice ? String(initial.compareAtPrice / 100) : "");
  const [tags, setTags] = useState(initial?.tags.join(", ") ?? "");
  const [specs, setSpecs] = useState(initial?.specs.join("\n") ?? "");
  const [gen, setGen] = useState({ sizes: "S, M, L", colors: "Black:#1f1f1f, White:#f3f2ee", prefix: "" });
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((x) => ({ ...x, [k]: v }));
  const setVariant = (i: number, patch: Partial<Variant>) => set("variants", p.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const setImage = (i: number, patch: Partial<Img>) => set("images", p.images.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  const generate = () => {
    const sizes = gen.sizes.split(",").map((s) => s.trim()).filter(Boolean);
    const colors = gen.colors.split(",").map((c) => c.trim()).filter(Boolean).map((c) => { const [name, hex] = c.split(":"); return { name: name.trim(), hex: (hex ?? "#cccccc").trim() }; });
    const prefix = (gen.prefix || p.name.split(/\s+/).map((w) => w[0]).join("")).toUpperCase().slice(0, 6) || "SKU";
    const existing = new Map(p.variants.map((v) => [v.sku, v]));
    const made = colors.flatMap((c) => sizes.map((s) => { const sku = `${prefix}-${c.name.slice(0, 3).toUpperCase()}-${s.replace(/\s/g, "")}`; return existing.get(sku) ?? { sku, size: s, color: c.name, colorHex: c.hex, stock: 0 }; }));
    set("variants", made);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const body = {
      name: p.name, slug: p.slug || undefined, description: p.description, category: p.category,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean), specs: specs.split("\n").map((s) => s.trim()).filter(Boolean),
      price: Math.round(parseFloat(price || "0") * 100), compareAtPrice: compare ? Math.round(parseFloat(compare) * 100) : null,
      images: p.images.filter((i) => i.url.trim()).map((i) => ({ url: i.url.trim(), alt: i.alt || p.name, color: i.color || undefined })),
      variants: p.variants.map((v) => ({ sku: v.sku.trim(), size: v.size.trim(), color: v.color.trim(), colorHex: v.colorHex, stock: Number(v.stock) || 0 })),
      lowStockThreshold: Number(p.lowStockThreshold) || 0, featured: p.featured, active: p.active,
    };
    try {
      await apiFetch(initial ? `/admin/products/${initial.id}` : "/admin/products", { method: initial ? "PUT" : "POST", body });
      router.push("/admin/products");
    } catch (err) { setError(err instanceof ApiError ? err.message : "Could not save"); setBusy(false); window.scrollTo({ top: 0, behavior: "smooth" }); }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-3xl font-semibold">{initial ? `Edit: ${initial.name}` : "New product"}</h1>
        <div className="flex gap-2"><button type="button" className="btn btn-outline btn-sm" onClick={() => router.push("/admin/products")}>Cancel</button><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Saving..." : "Save product"}</button></div></div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}

      <section className="card grid gap-4 p-5 sm:grid-cols-2" aria-label="Basics">
        <div className="sm:col-span-2"><L id="name" label="Name"><input id="name" required className="field" value={p.name} onChange={(e) => set("name", e.target.value)} /></L></div>
        <L id="slug" label="URL slug (optional)"><input id="slug" className="field" value={p.slug} placeholder="auto-generated" onChange={(e) => set("slug", e.target.value)} /></L>
        <L id="cat" label="Category"><select id="cat" className="field" value={p.category} onChange={(e) => set("category", e.target.value)}><option>apparel</option><option>shoes</option><option>accessories</option></select></L>
        <L id="price" label="Price (USD)"><input id="price" required type="number" min="0" step="0.01" className="field" value={price} onChange={(e) => setPrice(e.target.value)} /></L>
        <L id="cmp" label="Compare-at price (shows as a sale)"><input id="cmp" type="number" min="0" step="0.01" className="field" value={compare} onChange={(e) => setCompare(e.target.value)} /></L>
        <div className="sm:col-span-2"><L id="desc" label="Description"><textarea id="desc" rows={3} className="field !min-h-24 py-2" value={p.description} onChange={(e) => set("description", e.target.value)} /></L></div>
        <L id="tags" label="Tags (comma separated)"><input id="tags" className="field" value={tags} onChange={(e) => setTags(e.target.value)} /></L>
        <L id="low" label="Low-stock alert at (units)"><input id="low" type="number" min="0" className="field" value={p.lowStockThreshold} onChange={(e) => set("lowStockThreshold", Number(e.target.value))} /></L>
        <div className="sm:col-span-2"><L id="specs" label="Details (one per line)"><textarea id="specs" rows={3} className="field !min-h-20 py-2" value={specs} onChange={(e) => setSpecs(e.target.value)} /></L></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={p.featured} onChange={(e) => set("featured", e.target.checked)} />Featured on the home page</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={p.active} onChange={(e) => set("active", e.target.checked)} />Visible in the store</label>
      </section>

      <section className="card p-5" aria-label="Images"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Images</h2><button type="button" className="btn btn-outline btn-sm" onClick={() => set("images", [...p.images, { url: "", alt: "", color: "" }])}><Plus aria-hidden className="size-4" />Add image</button></div>
        <p className="mb-3 text-xs text-muted">Use a path under <code>/products/</code> or a full https URL (allow-list remote hosts in next.config.ts). Set the colour to show an image only for that colour.</p>
        {p.images.map((im, i) => (<div key={i} className="mb-2 grid gap-2 sm:grid-cols-[2fr_2fr_1fr_auto]">
          <input aria-label={`Image ${i + 1} URL`} placeholder="/products/example.jpg" className="field" value={im.url} onChange={(e) => setImage(i, { url: e.target.value })} />
          <input aria-label={`Image ${i + 1} alt text`} placeholder="Alt text" className="field" value={im.alt} onChange={(e) => setImage(i, { alt: e.target.value })} />
          <input aria-label={`Image ${i + 1} colour`} placeholder="Colour" className="field" value={im.color ?? ""} onChange={(e) => setImage(i, { color: e.target.value })} />
          <button type="button" aria-label={`Remove image ${i + 1}`} className="grid size-11 place-items-center rounded-lg hover:bg-sand" onClick={() => set("images", p.images.filter((_, j) => j !== i))}><Trash2 aria-hidden className="size-4" /></button></div>))}</section>

      <section className="card p-5" aria-label="Variants"><h2 className="mb-1 font-semibold">Variants &amp; SKUs</h2>
        <p className="mb-3 text-xs text-muted">{initial ? "Stock for existing SKUs is managed from the Inventory screen (live, race-safe); only new SKUs take the number entered here." : "Set opening stock per variant."}</p>
        <div className="mb-4 grid gap-2 rounded-xl bg-sand p-3 sm:grid-cols-[1fr_1.4fr_110px_auto]">
          <input aria-label="Sizes" className="field" value={gen.sizes} onChange={(e) => setGen({ ...gen, sizes: e.target.value })} placeholder="Sizes: S, M, L" />
          <input aria-label="Colours" className="field" value={gen.colors} onChange={(e) => setGen({ ...gen, colors: e.target.value })} placeholder="Colours: Black:#1f1f1f, White:#f3f2ee" />
          <input aria-label="SKU prefix" className="field" value={gen.prefix} onChange={(e) => setGen({ ...gen, prefix: e.target.value })} placeholder="SKU prefix" />
          <button type="button" className="btn btn-outline btn-sm !min-h-11" onClick={generate}><Wand2 aria-hidden className="size-4" />Generate</button></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[640px]"><thead><tr><th className="th">SKU</th><th className="th">Size</th><th className="th">Colour</th><th className="th">Hex</th><th className="th">Stock</th><th className="th" /></tr></thead>
          <tbody>{p.variants.map((v, i) => (<tr key={i}>
            {(["sku", "size", "color", "colorHex"] as const).map((k) => <td key={k} className="p-1"><input aria-label={`Variant ${i + 1} ${k}`} className="field !min-h-10 text-sm" value={v[k]} onChange={(e) => setVariant(i, { [k]: e.target.value })} /></td>)}
            <td className="p-1"><input aria-label={`Variant ${i + 1} stock`} type="number" min="0" className="field !min-h-10 w-24 text-sm" value={v.stock} onChange={(e) => setVariant(i, { stock: Number(e.target.value) })} /></td>
            <td className="p-1"><button type="button" aria-label={`Remove variant ${i + 1}`} className="grid size-10 place-items-center rounded-lg hover:bg-sand" onClick={() => set("variants", p.variants.filter((_, j) => j !== i))}><Trash2 aria-hidden className="size-4" /></button></td></tr>))}</tbody></table></div>
        <button type="button" className="btn btn-outline btn-sm mt-3" onClick={() => set("variants", [...p.variants, { sku: "", size: "", color: "", colorHex: "#cccccc", stock: 0 }])}><Plus aria-hidden className="size-4" />Add variant</button></section>
    </form>
  );
}
