import "server-only";
import { cookies } from "next/headers";
import type { Session } from "./types";

const API = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:5080";

/** Szerveroldali API-hívás a böngésző sütijével (a munkamenet így az API-ban dől el). */
export async function serverApi<T>(path: string): Promise<T | null> {
  const jar = await cookies();
  const res = await fetch(API + path, {
    headers: { cookie: jar.toString(), accept: "application/json" },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return (await res.json()) as T;
}

export async function getSession(): Promise<Session | null> {
  const me = await serverApi<{ session: Session | null }>("/api/auth/me");
  return me?.session ?? null;
}
