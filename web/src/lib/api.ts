/** One fetch helper for both worlds.
 *  Server components call the Express API directly (and let Next cache the response briefly);
 *  the browser calls same-origin /api/* which next.config.ts proxies to Express. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

const SERVER_API = (process.env.API_URL ?? "http://localhost:4000").replace(/\/$/, "");

type Opts = { method?: string; body?: unknown; revalidate?: number | false; cookie?: string };

export async function apiFetch<T>(path: string, opts: Opts = {}): Promise<T> {
  const isServer = typeof window === "undefined";
  const url = isServer ? `${SERVER_API}/api${path}` : `/api${path}`;
  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers: { ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.cookie ? { cookie: opts.cookie } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
    ...(isServer ? (opts.revalidate === false ? { cache: "no-store" as const } : { next: { revalidate: opts.revalidate ?? 15 } }) : { cache: "no-store" as const }),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(data.details) ? data.details.map((d: { path?: string; message: string }) => d.path ? `${d.path}: ${d.message}` : d.message).join(", ") : "";
    throw new ApiError(res.status, [data.error ?? `Request failed (${res.status})`, detail].filter(Boolean).join(" - "), data.details);
  }
  return data as T;
}
