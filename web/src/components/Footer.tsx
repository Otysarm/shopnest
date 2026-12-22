import { Lock, RotateCcw, Truck } from "lucide-react";
import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-sand">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:grid-cols-3 sm:px-6">
        {[[Truck, "Free shipping over $75", "Standard delivery in 3-5 days"], [RotateCcw, "30-day returns", "Unworn, with tags"], [Lock, "Secure checkout", "Pay with Stripe or PayPal"]].map(([Icon, t, s]) => {
          const I = Icon as typeof Truck;
          return <div key={t as string} className="flex items-start gap-3"><I aria-hidden className="mt-0.5 size-5 text-accent" /><div><p className="font-semibold">{t as string}</p><p className="text-sm text-muted">{s as string}</p></div></div>;
        })}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-muted sm:flex-row sm:px-6">
          <p className="font-display text-lg font-semibold text-ink">ShopNest</p>
          <nav aria-label="Footer" className="flex gap-5"><Link href="/shop" className="py-1 hover:text-ink">Shop</Link><Link href="/account" className="py-1 hover:text-ink">Account</Link><Link href="/cart" className="py-1 hover:text-ink">Bag</Link></nav>
          <p>&copy; {new Date().getFullYear()} ShopNest. Demo storefront.</p>
        </div>
      </div>
    </footer>
  );
}
