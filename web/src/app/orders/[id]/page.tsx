"use client";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { OrderDetail } from "@/components/OrderParts";
import { useApi } from "@/lib/hooks";
import type { Order } from "@/lib/types";

function Inner() {
  const { id } = useParams<{ id: string }>();
  const t = useSearchParams().get("t");
  const { data, error, loading } = useApi<{ order: Order }>(`/orders/${id}${t ? `?t=${t}` : ""}`);
  if (loading) return <p className="py-24 text-center text-muted">Loading your order...</p>;
  if (error || !data) return <div className="py-24 text-center"><h1 className="font-display text-2xl font-semibold">Order not found</h1><p className="mt-2 text-muted">Sign in, or use the link from your confirmation email.</p></div>;
  return <OrderDetail order={data.order} />;
}
export default function OrderPage() { return <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6"><h1 className="mb-6 font-display text-3xl font-semibold">Track your order</h1><Suspense><Inner /></Suspense></div>; }
