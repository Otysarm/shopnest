"use client";
import { useEffect, useState } from "react";

import { apiFetch } from "./api";
import type { CartLine } from "./types";

export type Validated = {
  lines: (CartLine & { stock?: number; available: boolean; issue: string | null })[];
  totals: { subtotal: number; shipping: number; tax: number; total: number }; ok: boolean;
};

/** Re-prices the cart on the server (source of truth for price + stock). */
export function useValidatedCart(lines: CartLine[], shippingMethod: "standard" | "express" = "standard") {
  const key = JSON.stringify([lines.map((l) => [l.productId, l.sku, l.qty]), shippingMethod]);
  const [state, setState] = useState<{ key: string; v?: Validated; error?: string }>({ key: "" });
  useEffect(() => {
    if (!lines.length) return;
    let alive = true;
    apiFetch<Validated>("/cart/validate", { method: "POST", body: { items: lines.map((l) => ({ productId: l.productId, sku: l.sku, qty: l.qty })), shippingMethod } })
      .then((v) => alive && setState({ key, v })).catch((e: Error) => alive && setState({ key, error: e.message }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const fresh = state.key === key;
  return { validated: fresh ? state.v : state.v, loading: lines.length > 0 && !fresh, error: fresh ? state.error : undefined };
}
