"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  estimatedHf,
  localTime,
  type HarmonicSessionItem,
  type WeekendEvent,
} from "@/lib/weekend";
import type { MarketHealthRow } from "@/lib/usePortfolio";
import { weekendNotices } from "@/lib/weekendNotices";
import p from "./positions.module.css";

export function useWeekendEvents(enabled: boolean) {
  const [events, setEvents] = useState<WeekendEvent[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const res = await fetch("/api/oracle/events", {
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && Array.isArray(data.events)) setEvents(data.events);
        }
      } catch {
        /* Retry on the next poll. */
      }
      if (!cancelled) timer = setTimeout(load, 60000);
    }
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled]);
  return events;
}

const money = (n: number) =>
  n.toLocaleString(undefined, { style: "currency", currency: "USD" });
export function WeekendCard({
  row,
  session,
  shock,
  wallet,
  events,
  threshold,
  enabled,
}: {
  row: MarketHealthRow;
  session: HarmonicSessionItem;
  shock: number;
  wallet?: string;
  events: WeekendEvent[];
  threshold: number;
  enabled: boolean;
}) {
  const { mark, reopen, verdict, symbol } = session;
  const hf = mark
    ? estimatedHf(row.coll, mark.price, row.spec.liqThreshold, row.debtValueUsd)
    : null;
  const fridayDelta = mark?.friday
    ? (mark.price / mark.friday - 1) * 100
    : null;
  const repay = "/app/routes?preset=repay&mode=live&market=" + symbol;
  const key =
    wallet && enabled && (row.coll > 0 || row.debt > 0)
      ? "lengo:weekend:" + wallet.toLowerCase() + ":" + symbol
      : "";
  const [notice, setNotice] = useState({ key: "", text: "" });
  useEffect(() => {
    if (!key) return;
    try {
      const previous = JSON.parse(localStorage.getItem(key) || "{}");
      const { state, messages } = weekendNotices(
        previous,
        events,
        symbol,
        mark,
        fridayDelta,
        hf,
        threshold,
        row.debt,
        row.hf,
        reopen ? localTime(reopen) : null,
        Date.now(),
      );
      localStorage.setItem(key, JSON.stringify(state));
      if (messages.length) setNotice({ key, text: messages.join(" ") });
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
  }, [
    key,
    events,
    mark,
    fridayDelta,
    hf,
    reopen,
    row.debt,
    row.hf,
    symbol,
    threshold,
  ]);

  return (
    <section className={p.weekend} aria-label={symbol + " Weekend Mode"}>
      <div className={p.weekHeader}>
        <h3>Weekend Mode</h3>
        {mark && <details className={p.markDetails}>
          <summary>Price details</summary>
          <div>
            <strong>{mark.final ? "Final mark" : "Running mark"}</strong>
            <span>Trades through {localTime(mark.through)}</span>
            {mark.tx && <a href={"https://robinhoodchain.blockscout.com/tx/" + mark.tx} target="_blank" rel="noreferrer">Onchain update · {localTime(mark.writtenThrough!)} ↗</a>}
          </div>
        </details>}
      </div>
      <div className={p.weekQuote}>
        <div><small>{mark || row.lastChainlink === null ? "Weekend Mark" : "Last Chainlink price"}</small>
          <b>{mark ? money(mark.price) : row.lastChainlink !== null ? money(row.lastChainlink) : "Unavailable"}</b>
          {fridayDelta !== null && <span>{fridayDelta > 0 ? "+" : ""}{fridayDelta.toFixed(2)}% vs Friday</span>}
          {!mark && row.lastChainlink !== null && <span>Weekend Mark unavailable</span>}
        </div>
        {(reopen || ["weekend","halted","closed"].includes(verdict)) && <div><small>Scheduled reopen</small>
          {reopen ? <><strong>{new Date(reopen).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</strong>
            <span>{new Date(reopen).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}</span></> : <strong>To be confirmed</strong>}
        </div>}
      </div>
      {hf !== null && <div className={p.weekRisk}>
        <small>Health factor · using current debt</small>
        <dl>{[["Now", row.hf], ["At mark", hf], [shock + "% shock", hf * (1 + shock / 100)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{Number(value).toFixed(2)}</dd></div>)}</dl>
      </div>}
      {key && notice.key === key && <strong role="status">{notice.text}</strong>}
      <div className={p.weekActions}>
        <Link href={repay}>Cross-chain repay →</Link>
        <Link href={"/app?market=" + symbol + "&act=Deposit"}>Top up collateral</Link>
      </div>
    </section>
  );
}
