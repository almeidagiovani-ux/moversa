import { useCallback, useEffect, useState } from "react";
import { io } from "socket.io-client";

export async function api<T>(
  url: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api" + url, {
      method,
      signal: AbortSignal.timeout(url.endsWith("/analysis") ? 300000 : 12000),
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Sem resposta do servidor. Tente novamente.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new Error(data?.error ?? "Falha ao carregar os dados.");
  return data;
}
export const path = (id: string) => "/contacts/" + id;

export function useLive() {
  const [revision, setRevision] = useState(0);
  const [connected, setConnected] = useState(false);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    const socket = io({ transports: ["websocket", "polling"], tryAllTransports: true });
    socket.on("connect", () => {
      setConnected(true);
      refresh();
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("updated", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      socket.disconnect();
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  return { connected, revision, refresh };
}
export type Live = ReturnType<typeof useLive>;

export function useData<T>(url: string, revision: number) {
  const [snapshot, set] = useState<{ url: string; data?: T; error?: string }>();
  useEffect(() => {
    let current = true;
    api<T>(url)
      .then((data) => {
        if (current) set({ url, data });
      })
      .catch((err) => {
        if (current)
          set((previous) => ({
            url,
            error: err.message,
            data: previous?.url === url ? previous.data : undefined,
          }));
      });
    return () => {
      current = false;
    };
  }, [url, revision]);
  return snapshot?.url === url ? snapshot : { url };
}
