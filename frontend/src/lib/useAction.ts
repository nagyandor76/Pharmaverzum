"use client";

import { useCallback, useState } from "react";

/** Mutáció futtatása: foglaltság + hibaüzenet, siker után opcionális frissítés. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (fn: () => Promise<unknown>, after?: () => unknown) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await after?.();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}
