"use client";
import { useEffect, useState } from "react";
import {
  stockSession,
  stockSymbols,
  type HarmonicSessionItem,
} from "./weekend";

const unknown = () =>
  Object.fromEntries(
    stockSymbols.map((symbol) => [symbol, stockSession(symbol, "")]),
  );
export function useHarmonicSessions() {
  const [sessions, setSessions] =
    useState<Record<string, HarmonicSessionItem>>(unknown);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      let next = unknown();
      try {
        const res = await fetch("/api/oracle/session", {
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.ok) next = { ...next, ...data.sessions };
        }
      } catch {
        /* Publish unknown on failed reads. */
      }
      if (cancelled) return;
      setSessions((last) =>
        Object.fromEntries(
          stockSymbols.map((symbol) => {
            const row = next[symbol];
            if (!row.rowAt && last[symbol]?.rowAt) {
              const rowAt = last[symbol].rowAt;
              return [
                symbol,
                {
                  ...row,
                  rowAt,
                  ageSec: Math.max(
                    0,
                    Math.ceil((Date.now() - Date.parse(rowAt)) / 1000),
                  ),
                },
              ];
            }
            return [symbol, row];
          }),
        ),
      );
      setLoading(false);
      timer = setTimeout(load, 60000);
    }
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);
  return { sessions, loading };
}
