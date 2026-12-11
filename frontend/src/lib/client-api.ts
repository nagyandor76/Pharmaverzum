"use client";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Böngészőoldali hívás a saját origin /api útvonalára (a proxy továbbítja a C# API-hoz). */
export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.body === undefined ? "GET" : "POST"),
    headers: init?.body === undefined ? { accept: "application/json" } : { "content-type": "application/json", accept: "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = "Hiba történt. Próbálja újra.";
    try {
      const j = await res.json();
      msg = j.error ?? j.detail ?? j.title ?? msg;
    } catch { /* nem JSON */ }
    if (res.status === 401 && msg === "Hiba történt. Próbálja újra.") msg = "Ehhez be kell lépnie.";
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
