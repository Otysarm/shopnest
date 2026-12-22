"use client";
import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";

import type { CartLine } from "./types";

const KEY = "shopnest.cart.v1";
const MAX_QTY = 10;
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; } };
const subscribe = (cb: () => void) => { listeners.add(cb); window.addEventListener("storage", cb); return () => { listeners.delete(cb); window.removeEventListener("storage", cb); }; };
const write = (lines: CartLine[]) => { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* private mode */ } listeners.forEach((l) => l()); };

type Ctx = {
  lines: CartLine[]; count: number; subtotal: number;
  add: (line: CartLine) => void; setQty: (sku: string, qty: number) => void; remove: (sku: string) => void; clear: () => void;
};
const CartContext = createContext<Ctx>(null as unknown as Ctx);
export const useCart = () => useContext(CartContext);

export function CartProvider({ children }: { children: React.ReactNode }) {
  // External-store pattern: the server renders an empty cart, the browser then swaps in localStorage with no hydration mismatch.
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  const lines = useMemo<CartLine[]>(() => { try { return JSON.parse(raw); } catch { return []; } }, [raw]);

  const add = useCallback((line: CartLine) => {
    const cur: CartLine[] = JSON.parse(read());
    const i = cur.findIndex((l) => l.sku === line.sku);
    if (i >= 0) cur[i] = { ...cur[i], ...line, qty: Math.min(MAX_QTY, cur[i].qty + line.qty) };
    else cur.push({ ...line, qty: Math.min(MAX_QTY, line.qty) });
    write(cur);
  }, []);
  const setQty = useCallback((sku: string, qty: number) => write((JSON.parse(read()) as CartLine[]).map((l) => (l.sku === sku ? { ...l, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : l))), []);
  const remove = useCallback((sku: string) => write((JSON.parse(read()) as CartLine[]).filter((l) => l.sku !== sku)), []);
  const clear = useCallback(() => write([]), []);

  const value = useMemo(() => ({
    lines, count: lines.reduce((s, l) => s + l.qty, 0), subtotal: lines.reduce((s, l) => s + l.qty * l.unitPrice, 0), add, setQty, remove, clear,
  }), [lines, add, setQty, remove, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
