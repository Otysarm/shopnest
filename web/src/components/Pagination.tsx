import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

export default function Pagination({ page, pages, params }: { page: number; pages: number; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    if (p > 1) q.set("page", String(p)); else q.delete("page");
    return `/shop${q.size ? `?${q}` : ""}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-2">
      {page > 1 && <Link href={href(page - 1)} className="btn btn-outline btn-sm" rel="prev"><ChevronLeft aria-hidden className="size-4" />Prev</Link>}
      {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
        <Link key={p} href={href(p)} aria-current={p === page ? "page" : undefined} className={`grid size-10 place-items-center rounded-full text-sm font-semibold ${p === page ? "bg-ink text-white" : "hover:bg-sand"}`}>{p}</Link>))}
      {page < pages && <Link href={href(page + 1)} className="btn btn-outline btn-sm" rel="next">Next<ChevronRight aria-hidden className="size-4" /></Link>}
    </nav>
  );
}
