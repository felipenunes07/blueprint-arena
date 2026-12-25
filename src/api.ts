import { createContext, useContext } from "react";
import { createDemo } from "./demo.ts";

/** The demo has no server and no accounts. It's built with `npm run build:demo`. */
export const DEMO = import.meta.env.MODE === "demo";

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (DEMO) return createDemo(localStorage)(method, path, body) as T;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Can't reach the server. Check that it's running and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data as T;
}

export type User = { id: number; email: string };
export const AuthContext = createContext<{ user: User | null; setUser: (u: User | null) => void }>({ user: null, setUser: () => {} });
export const useAuth = () => useContext(AuthContext);
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
