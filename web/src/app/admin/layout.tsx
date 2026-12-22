"use client";
import { ClipboardList, LayoutDashboard, Mail, Package, Store } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/lib/auth";

const NAV = [["/admin", "Dashboard", LayoutDashboard], ["/admin/products", "Inventory", Package], ["/admin/orders", "Orders", ClipboardList], ["/admin/emails", "Email outbox", Mail]] as const;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const router = useRouter(), path = usePathname();
  useEffect(() => { if (user === null) router.replace("/account?next=/admin"); }, [user, router]);

  if (user === undefined) return <p className="py-24 text-center text-muted">Loading...</p>;
  if (!user) return null;
  if (user.role !== "admin") return <div className="py-24 text-center"><h1 className="font-display text-3xl font-semibold">Admins only</h1><p className="mt-2 text-muted">Your account doesn&rsquo;t have access to this area.</p><Link href="/" className="btn btn-primary mt-6">Back to the store</Link></div>;
  return (
    <div className="mx-auto grid max-w-[1400px] gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[210px_1fr]">
      <aside className="lg:sticky lg:top-28 lg:h-fit">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-muted">Admin</p>
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:flex-col">
          {NAV.map(([href, label, Icon]) => {
            const on = href === "/admin" ? path === href : path.startsWith(href);
            return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium ${on ? "bg-ink text-white" : "hover:bg-sand"}`}><Icon aria-hidden className="size-4" />{label}</Link>;
          })}
          <Link href="/" className="flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium text-muted hover:bg-sand lg:mt-4"><Store aria-hidden className="size-4" />View store</Link>
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
