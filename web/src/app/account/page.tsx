"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

function Inner() {
  const { user, login, register, logout } = useAuth();
  const router = useRouter(), next = useSearchParams().get("next");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError("");
    try {
      const u = mode === "login" ? await login(String(f.get("email")), String(f.get("password"))) : await register(String(f.get("name")), String(f.get("email")), String(f.get("password")));
      router.push(next && next.startsWith("/") ? next : u.role === "admin" ? "/admin" : "/account/orders");
    } catch (err) { setError(err instanceof ApiError ? err.message : "Something went wrong"); setBusy(false); }
  }

  if (user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-display text-3xl font-semibold">Hi, {user.name.split(" ")[0]}</h1><p className="mt-2 text-muted">{user.email}</p>
        <div className="mt-8 flex flex-col gap-3"><button className="btn btn-primary" onClick={() => router.push("/account/orders")}>My orders</button>
          {user.role === "admin" && <button className="btn btn-outline" onClick={() => router.push("/admin")}>Admin panel</button>}
          <button className="btn btn-outline" onClick={() => logout()}>Sign out</button></div></div>);
  }
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-display text-4xl font-semibold">{mode === "login" ? "Sign in" : "Create account"}</h1>
      <form onSubmit={submit} className="card mt-8 space-y-4 p-6">
        {mode === "register" && <div><label className="label" htmlFor="name">Full name</label><input id="name" name="name" required autoComplete="name" className="field" /></div>}
        <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" className="field" /></div>
        <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} className="field" />
          {mode === "register" && <p className="mt-1 text-xs text-muted">At least 8 characters.</p>}</div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" className="w-full text-sm font-medium underline underline-offset-4" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}</button>
      </form>
      <p className="mt-5 rounded-lg bg-sand p-4 text-xs text-muted"><b>Demo logins</b> (after seeding): customer@shopnest.test / Customer123! &middot; admin@shopnest.test / Admin123!</p>
    </div>
  );
}
export default function Account() { return <Suspense><Inner /></Suspense>; }
