import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="font-display text-6xl font-semibold">404</p>
      <p className="mt-3 text-muted">We couldn&rsquo;t find that page.</p>
      <Link href="/shop" className="btn btn-primary mt-8">Keep shopping</Link>
    </div>
  );
}
