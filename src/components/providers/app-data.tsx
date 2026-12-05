"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getDb } from "@/lib/db/client";

type Status = "loading" | "ready" | "error";

interface AppDataContextValue {
  status: Status;
  error: string | null;
  /** Incrementa para forçar a recarga das queries após uma mutação. */
  revision: number;
  refresh: () => void;
}

const AppDataContext = createContext<AppDataContextValue>({
  status: "loading",
  error: null,
  revision: 0,
  refresh: () => {},
});

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getDb()
      .then(() => {
        if (!cancelled) setStatus("ready");
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setStatus("error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = useCallback(() => setRevision((r) => r + 1), []);
  const value = useMemo(() => ({ status, error, revision, refresh }), [status, error, revision, refresh]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  return useContext(AppDataContext);
}
