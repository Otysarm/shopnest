"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useTransition } from "react";

/** URL-as-state for the catalog filters: every filter lives in the query string, so pages are shareable and server-rendered. */
export function useUrlState() {
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const [pending, start] = useTransition();
  const push = useCallback((mutate: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params.toString());
    mutate(next);
    next.delete("page");   // any filter change returns to page 1
    start(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }, [params, pathname, router]);
  const list = (key: string) => params.get(key)?.split(",").filter(Boolean) ?? [];
  const toggle = (key: string, value: string) => push((p) => {
    const cur = new Set(list(key));
    if (cur.has(value)) cur.delete(value); else cur.add(value);
    if (cur.size) p.set(key, [...cur].join(",")); else p.delete(key);
  });
  const set = (key: string, value: string | null) => push((p) => { if (value) p.set(key, value); else p.delete(key); });
  return { params, pending, list, toggle, set, push, pathname };
}
