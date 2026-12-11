"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./client-api";

/** GET-adat betöltése; `reload()` újrakéri. `url = null` esetén nem tölt. */
export function useApi<T>(url: string | null): { data: T | null; error: string | null; reload: () => Promise<void> } {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string | null }>({ url: null, data: null, error: null });
  const [version, setVersion] = useState(0);
  const waiters = useRef<(() => void)[]>([]);

  useEffect(() => {
    if (!url) return;
    let off = false;
    api<T>(url).then(
      (data) => { if (!off) setState({ url, data, error: null }); },
      (e: Error) => { if (!off) setState({ url, data: null, error: e.message }); },
    ).finally(() => {
      if (off) return;
      const w = waiters.current;
      waiters.current = [];
      w.forEach((f) => f());
    });
    return () => { off = true; };
  }, [url, version]);

  const reload = useCallback(() => new Promise<void>((resolve) => {
    if (!url) return resolve();
    waiters.current.push(resolve);
    setVersion((v) => v + 1);
  }), [url]);

  // Más URL-re váltáskor a régi adat nem látszik.
  const fresh = state.url === url;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, reload };
}
