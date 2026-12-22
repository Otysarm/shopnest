"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { apiFetch } from "./api";
import type { User } from "./types";

type Ctx = {
  user: User | null | undefined;   // undefined = still checking, null = signed out
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    apiFetch<{ user: User | null }>("/auth/me").then((r) => alive && setUser(r.user)).catch(() => alive && setUser(null));
    return () => { alive = false; };
  }, []);
  const login = useCallback(async (email: string, password: string) => { const r = await apiFetch<{ user: User }>("/auth/login", { method: "POST", body: { email, password } }); setUser(r.user); return r.user; }, []);
  const register = useCallback(async (name: string, email: string, password: string) => { const r = await apiFetch<{ user: User }>("/auth/register", { method: "POST", body: { name, email, password } }); setUser(r.user); return r.user; }, []);
  const logout = useCallback(async () => { await apiFetch("/auth/logout", { method: "POST" }); setUser(null); }, []);
  const value = useMemo(() => ({ user, login, register, logout }), [user, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
