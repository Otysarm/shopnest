"use client";
import { useParams } from "next/navigation";

import ProductForm from "@/components/ProductForm";
import { useApi } from "@/lib/hooks";
import type { Product } from "@/lib/types";

export default function EditProduct() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useApi<{ product: Product }>(`/admin/products/${id}`);
  if (loading) return <p className="text-muted">Loading...</p>;
  if (error || !data) return <p className="text-sale">Product not found.</p>;
  return <ProductForm initial={data.product} />;
}
