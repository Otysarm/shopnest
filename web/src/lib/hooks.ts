"use client";
import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "./api";

/** Tiny data hook. `loading` is derived (not set in an effect), so there are no cascading renders. */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ key?: string; data?: T; error?: Error }>({});
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    apiFetch<T>(path).then((data) => alive && setState({ key: path, data })).catch((error: Error) => alive && setState({ key: path, error }));
    return () => { alive = false; };
  }, [path, tick]);
  const current = state.key === path;
  return { data: current ? state.data : undefined, error: current ? state.error : undefined, loading: !!path && !current, reload: useCallback(() => setTick((t) => t + 1), []) };
}

/** Live stock: subscribes to Socket.IO events for one product (or the whole inventory for admins). */
export function useStockStream(opts: { productId?: string; inventory?: boolean }, onUpdate: (u: { productId: string; sku: string; stock: number }) => void) {
  const { productId, inventory } = opts;
  useEffect(() => {
    let socket: import("socket.io-client").Socket | undefined;
    let cancelled = false;
    import("socket.io-client").then(({ io }) => {
      if (cancelled) return;
      socket = io(process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000", { transports: ["websocket", "polling"], reconnectionDelayMax: 10000 });
      socket.on("connect", () => { if (productId) socket!.emit("watch", productId); if (inventory) socket!.emit("watch:inventory"); });
      socket.on("stock:update", onUpdate);
    });
    return () => { cancelled = true; socket?.close(); };
  }, [productId, inventory, onUpdate]);
}
