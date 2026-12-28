"use client";
import { sessionMessage } from "@/lib/weekend";
import { useWeekendEvents, WeekendCard } from "./WeekendCard";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Pair } from "../../TokenIcon";
import s from "../trade.module.css";
import p from "./positions.module.css";
import { usePortfolio, type MarketHealthRow } from "@/lib/usePortfolio";
import { useHarmonicSessions } from "@/lib/useHarmonicSession";
import { explorerOf } from "@/lib/chain";
import { useToast } from "../../Toaster";

const usd = (n: number, d = 2) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const hfTxt = (h: number) => (h === Infinity ? "No debt" : h.toFixed(2));
const tone = (h: number) => (h === Infinity || h >= 1.3 ? s.ok : h >= 1.15 ? s.warn : s.bad);
const fmtAge = (sec: number) => {
  if (sec <= 0) return "live";
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m ago`;
  return `${Math.floor(sec / 86400)}d ${Math.floor((sec % 86400) / 3600)}h ago`;
};

type FilterTab = "All" | "My Positions" | "Crypto" | "RWA Stocks";

export default function PositionsPage() {
  const P = usePortfolio();
  const toast = useToast();
  const { sessions: harmonicSessions } = useHarmonicSessions();
  const [tab, setTab] = useState<FilterTab>("All");
  const [shockPct, setShockPct] = useState<number>(0); // 0, -15, -30, -45
  const [alertHf, setAlertHf] = useState<string>("1.30");
  const [tgChatId, setTgChatId] = useState<string>("");
  const [alertEnabled, setAlertEnabled] = useState<boolean>(true);
  const [savedAlert, setSavedAlert] = useState({ wallet: "", threshold: 1.3, enabled: true });
  const watch = Boolean(P.address && savedAlert.wallet === P.address && savedAlert.enabled);
  const weekendEvents = useWeekendEvents(watch);
  const [alertSaving, setAlertSaving] = useState<boolean>(false);
  const [botReady, setBotReady] = useState<boolean>(true);

  useEffect(() => {
    if (!P.address) return;
    let active = true;
    const account = P.address;
    const loadAlert = () =>
      fetch(`/api/alerts?account=${P.address}`)
        .then((r) => r.json())
        .then((j) => {
          if (!active || !j.ok) return;
          setSavedAlert({ wallet: account, threshold: Number(j.alert?.hfThreshold ?? 1.3), enabled: j.alert?.enabled !== false });
          if (typeof j.botConfigured === "boolean") setBotReady(j.botConfigured);
          if (j.alert) {
            setAlertHf(Number(j.alert.hfThreshold).toFixed(2));
            setTgChatId(j.alert.telegramChatId || "");
            setAlertEnabled(Boolean(j.alert.enabled));
          }
        })
        .catch(() => {});
    loadAlert();
    const onFocus = () => loadAlert();
    window.addEventListener("focus", onFocus);
    return () => { active = false; window.removeEventListener("focus", onFocus); };
  }, [P.address]);

  async function saveAlert(sendTest = false) {
    if (!P.address) return;
    setAlertSaving(true);
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          account: P.address,
          hfThreshold: parseFloat(alertHf) || 1.3,
          telegramChatId: tgChatId,
          enabled: alertEnabled,
          test: sendTest,
        }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) {
        toast.push({ kind: "err", title: "Alert error", detail: j.error || "Failed to save alert" });
      } else {
        setSavedAlert({ wallet: P.address, threshold: Number(alertHf) || 1.3, enabled: alertEnabled });
        toast.push({
          kind: "ok",
          title: sendTest ? "Test alert sent to Telegram ✓" : "Position alert saved ✓",
          detail: `Triggers at HF ≤ ${(parseFloat(alertHf) || 1.3).toFixed(2)}`,
        });
      }
    } catch (e) {
      toast.push({ kind: "err", title: "Alert error", detail: (e as Error).message });
    } finally {
      setAlertSaving(false);
    }
  }

  const applyShock = (r: MarketHealthRow) => {
    const mult = 1 + shockPct / 100;
    const simPrice = r.price * mult;
    const simCollUsd = r.coll * simPrice;
    const simHf = r.debt <= 0 ? Infinity : (simCollUsd * r.spec.liqThreshold) / r.debt;
    const simLtv = simCollUsd > 0 ? r.debt / simCollUsd : 0;
    const simRoom = Math.max(0, Math.min(simCollUsd * r.spec.maxLtv - r.debt, r.poolAvailable));
    return { simPrice, simCollUsd, simHf, simLtv, simRoom };
  };

  const atRiskRows = P.rows.filter((r) => {
    const { simHf } = applyShock(r);
    return r.debt > 0 && simHf < 1.3;
  });
  const worstRow = atRiskRows.sort((a, b) => applyShock(a).simHf - applyShock(b).simHf)[0];

  const filtered = P.rows.filter((r) => {
    if (tab === "My Positions") return r.coll > 0 || r.debt > 0 || r.lenderClaim > 0;
    if (tab === "Crypto") return r.spec.category === "Crypto" || r.spec.category === "Stable" || r.spec.category === "Testnet";
    if (tab === "RWA Stocks") return r.spec.category === "Robinhood Stock";
    return true;
  });

  const debtLabel = [...new Set(P.rows.map((r) => r.spec.debtSymbol))].join(" / ");

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1>Position Health</h1>
          <p>
            Real-time Health Factor, Liquidation Price, and remaining borrow room across crypto &amp; RWA stock markets — read directly from onchain contracts.
          </p>
        </div>
        <span>
          {P.isMainnet ? `Robinhood Chain Mainnet · 4663${P.rows.some((r) => r.spec.chain) ? " + Base · 8453" : ""} · ${P.rows.length} Isolated Markets` : "Robinhood Chain Testnet · 46630"}
        </span>
      </div>

      {/* Portfolio Summary Strip */}
      <div className={`${p.summary} bevel`}>
        <div>
          <span>Total Collateral</span>
          <b>{P.loading ? <span className="skel skel-lg" /> : usd(P.totals.collUsd)}</b>
          <small>{P.loading ? <span className="skel skel-sm" /> : `${P.totals.activeCount} active position${P.totals.activeCount === 1 ? "" : "s"}`}</small>
        </div>
        <div>
          <span>Outstanding Debt</span>
          <b>{P.loading ? <span className="skel skel-lg" /> : usd(P.totals.debtUsd)}</b>
          <small>{debtLabel} · accrued RAY index</small>
        </div>
        <div>
          <span>Remaining Borrow Room</span>
          <b className={s.ok}>{P.loading ? <span className="skel skel-lg" /> : usd(P.totals.borrowRoomUsd)}</b>
          <small>inside market Max LTV &amp; pool liquidity</small>
        </div>
        <div>
          <span>Lowest Health Factor</span>
          <b className={tone(P.totals.minHf)}>{P.loading ? <span className="skel skel-md" /> : hfTxt(P.totals.minHf)}</b>
          <small>liquidatable below 1.00</small>
        </div>
        <div>
          <span>Lender Supply Claim</span>
          <b>{P.loading ? <span className="skel skel-lg" /> : usd(P.totals.lenderClaimUsd)}</b>
          <small>withdrawable idle {debtLabel}</small>
        </div>
        <div>
          <span>$LENGO Fee Tier</span>
          <b className={P.hasLengoTier ? s.ok : ""}>
            {P.loading ? <span className="skel skel-md" /> : P.hasLengoTier ? "0% Fee Tier" : `${P.lengoBal.toFixed(0)} LENGO`}
          </b>
          <small>
            <a href="https://robinhoodchain.blockscout.com/token/0xc256e0fb1f93164b8e499746bba593a8e40a7eef" target="_blank" rel="noreferrer">
              ≥250k LENGO · 0% 1Click fee ↗
            </a>
          </small>
        </div>
      </div>

      {/* Visual LT Proximity Warning Banner */}
      {worstRow && (() => {
        const sim = applyShock(worstRow);
        const crit = sim.simHf < 1.15;
        return (
          <div className={`${p.alertBox} ${crit ? p.alertCrit : ""} bevel`} role="alert">
            <div>
              <strong className={crit ? s.bad : s.warn}>
                {sim.simHf < 1.0
                  ? `⚠ LIQUIDATION THRESHOLD BREACHED · ${worstRow.spec.pair}`
                  : crit
                    ? `⚠ CRITICAL LT PROXIMITY · ${worstRow.spec.pair} (HF ${sim.simHf.toFixed(2)})`
                    : `● APPROACHING LIQUIDATION THRESHOLD · ${worstRow.spec.pair} (HF ${sim.simHf.toFixed(2)})`}
              </strong>
              <p>
                {shockPct < 0 ? `Under a ${shockPct}% price move, ` : ""}
                {worstRow.spec.collSymbol} LTV reaches <b>{(sim.simLtv * 100).toFixed(1)}%</b> against a{" "}
                <b>{Math.round(worstRow.spec.liqThreshold * 100)}% LT</b> (liquidation price{" "}
                <b>{usd(worstRow.liqPrice, worstRow.price >= 1000 ? 0 : 2)}</b>). Repay {worstRow.spec.debtSymbol} or add collateral to restore safety buffer.
              </p>
            </div>
            <div className={p.actions}>
              <Link href={`/app?market=${worstRow.spec.id}&act=Repay`} className={p.actPrimary}>
                Repay {worstRow.spec.debtSymbol} →
              </Link>
              {!worstRow.spec.chain && (
                <>
                  <Link href={`/app/routes?preset=repay&mode=live&market=${worstRow.spec.id}`}>
                    Repay from Any Chain →
                  </Link>
                  <Link href={`/app/routes?preset=exit&mode=live&market=${worstRow.spec.id}`}>
                    Position Exit →
                  </Link>
                </>
              )}
              <Link href={`/app?market=${worstRow.spec.id}&act=Deposit`}>
                Top-Up {worstRow.spec.collSymbol}
              </Link>
            </div>
          </div>
        );
      })()}

      {/* Filter & Price Shock Simulator Toolbar */}
      <div className={`${p.toolbar} bevel`}>
        <div className={p.tabs}>
          {(["All", "My Positions", "Crypto", "RWA Stocks"] as FilterTab[]).map((t) => (
            <button key={t} className={tab === t ? p.tabOn : ""} onClick={() => setTab(t)}>
              {t === "RWA Stocks" ? "RWA Stocks (NVDA · TSLA · AAPL)" : t}
            </button>
          ))}
        </div>
        <div className={p.shock}>
          <span>Stress shock:</span>
          {[0, -15, -30, -45].map((sh) => (
            <button key={sh} className={shockPct === sh ? p.shockOn : ""} onClick={() => setShockPct(sh)}>
              {sh === 0 ? "Live (0%)" : `${sh}%`}
            </button>
          ))}
        </div>
      </div>

      {/* Market Health Grid */}
      {P.loading ? (
        <div className={p.grid}>
          {Array.from({ length: 4 }).map((_, idx) => (
            <section key={idx} className={`${p.card} bevel`} style={{ padding: 20, gap: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="skel skel-lg" />
                <span className="skel skel-sm" />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>
                <span className="skel skel-row" style={{ height: 42 }} />
                <span className="skel skel-row" style={{ height: 42 }} />
                <span className="skel skel-row" style={{ height: 42 }} />
                <span className="skel skel-row" style={{ height: 42 }} />
              </div>
              <span className="skel skel-row" style={{ height: 22 }} />
            </section>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div key={tab} className={`${p.card} bevel pane-swap`} style={{ padding: 28, textAlign: "center" }}>
          <p style={{ color: "var(--tx2)", fontSize: 14 }}>
            {P.isConnected
              ? "No active collateral or lender positions in this filter yet."
              : "Connect your wallet to inspect live Health Factor, Liquidation Price, and borrow headroom across all markets."}
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 14 }}>
            <Link href="/app" className="btn btn-primary">Open Markets →</Link>
            <Link href="/app/routes?preset=collateral&mode=live" className="btn">Deposit Cross-Chain Collateral →</Link>
          </div>
        </div>
      ) : (
        <div key={`${tab}:${shockPct}`} className={`${p.grid} pane-swap`}>
          {filtered.map((r) => {
            const { simPrice, simCollUsd, simHf, simLtv, simRoom } = applyShock(r);
            const digits = r.price >= 1000 ? 0 : 2;
            const maxPct = (r.spec.maxLtv / 0.95) * 100;
            const liqPct = (r.spec.liqThreshold / 0.95) * 100;
            const curPct = Math.min(100, (simLtv / 0.95) * 100);
            const hasPos = r.coll > 0 || r.debt > 0;
            const cardCls =
              r.debt > 0 && simHf < 1.15
                ? p.cardCrit
                : r.debt > 0 && simHf < 1.3
                  ? p.cardWarn
                  : hasPos
                    ? p.cardActive
                    : "";

            return (
              <section key={r.spec.id} className={`${p.card} ${cardCls} bevel`}>
                <div className={p.cHead}>
                  <Pair a={r.spec.collSymbol} b={r.spec.debtSymbol} size={36} />
                  <div>
                    <h3>{r.spec.pair}</h3>
                    <small>
                      {r.spec.category}{r.spec.chain ? ` · ${r.spec.chain.name}` : ""} · Max LTV {Math.round(r.spec.maxLtv * 100)}% · LT {Math.round(r.spec.liqThreshold * 100)}% · {(r.spec.apr * 100).toFixed(1)}% APR
                      {r.spec.id === "AAPL" ? " · US Market Hours" : r.spec.category === "Robinhood Stock" ? " · 24/5 Session" : ""}
                    </small>
                  </div>
                  <div className={p.tags}>
                    <em style={r.isPoolLive ? { color: "var(--lime)", borderColor: "rgba(201,242,122,.4)" } : undefined}>
                      {r.isPoolLive ? "Live · Seeded" : "Deployed · Empty"}
                    </em>
                    {harmonicSessions[r.spec.id] && (() => {
                      const hs = harmonicSessions[r.spec.id];
                      const toneCls = hs.verdict === "halted" ? s.bad : hs.canExec ? s.ok : s.warn;
                      return (
                        <a
                          href={hs.endpointUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={sessionMessage(hs)}
                          style={{ textDecoration: "none" }}
                        >
                          <em className={toneCls}>
                            ● {hs.shortLabel} · {hs.ageSec < 0 ? "time unavailable" : fmtAge(hs.ageSec)} ↗
                          </em>
                        </a>
                      );
                    })()}
                    <em className={r.stale ? s.warn : ""}>
                      {r.priceAt > 0
                        ? `Oracle ${fmtAge(Math.max(0, Math.floor(Date.now() / 1000) - r.priceAt))} · ${r.stale ? "Stale" : "Fresh"}`
                        : "Oracle Live"}
                    </em>
                    {hasPos && (
                      <em className={tone(simHf)}>
                        {simHf === Infinity ? "Collateral Only" : simHf < 1 ? "Liquidatable" : simHf < 1.3 ? "Near LT" : "Healthy"}
                      </em>
                    )}
                  </div>
                </div>

                <div className={p.metrics}>
                  <div>
                    <span>Health Factor</span>
                    <b className={tone(simHf)}>{hfTxt(simHf)}</b>
                    <small>
                      {r.debt > 0 ? `${r.dropToLiqPct.toFixed(1)}% drop buffer` : `LT ${Math.round(r.spec.liqThreshold * 100)}%`}
                      {r.priceAt > 0 ? ` · ${fmtAge(Math.max(0, Math.floor(Date.now() / 1000) - r.priceAt))}` : ""}
                    </small>
                  </div>
                  <div>
                    <span>Liquidation Price</span>
                    <b>{r.liqPrice > 0 ? usd(r.liqPrice, digits) : "No debt"}</b>
                    <small>Oracle {usd(simPrice, digits)}{shockPct < 0 ? ` (${shockPct}%)` : ""}</small>
                  </div>
                  <div>
                    <span>Borrow Room Left</span>
                    <b className={simRoom > 0 ? s.ok : ""}>{usd(simRoom)}</b>
                    <small>Pool avail {usd(r.poolAvailable)}</small>
                  </div>
                  <div>
                    <span>Position (Coll / Debt)</span>
                    <b>{r.coll > 0 ? `${r.coll.toFixed(4)} ${r.spec.collSymbol}` : `0 ${r.spec.collSymbol}`}</b>
                    <small>{usd(simCollUsd)} · Debt {usd(r.debt)}</small>
                  </div>
                </div>

                <div className={p.gaugeWrap}>
                  <div className={p.gaugeTop}>
                    <span>
                      LTV: <b style={{ color: "var(--tx)" }}>{(simLtv * 100).toFixed(2)}%</b>
                    </span>
                    <span>
                      Max {Math.round(r.spec.maxLtv * 100)}% · Liq Threshold {Math.round(r.spec.liqThreshold * 100)}%
                    </span>
                  </div>
                  <div className={s.bar}>
                    <span className={s.zoneSafe} style={{ width: `${maxPct}%` }} />
                    <span className={s.zoneWarn} style={{ left: `${maxPct}%`, width: `${liqPct - maxPct}%` }} />
                    <span className={s.zoneLiq} style={{ left: `${liqPct}%` }} />
                    <i style={{ width: `${curPct}%` }} />
                    <em style={{ left: `${maxPct}%` }}>MAX {Math.round(r.spec.maxLtv * 100)}%</em>
                    <em style={{ left: `${liqPct}%` }} className={s.bad}>LT {Math.round(r.spec.liqThreshold * 100)}%</em>
                  </div>
                </div>

                {harmonicSessions[r.spec.id] && <WeekendCard row={r} session={harmonicSessions[r.spec.id]} shock={shockPct} wallet={P.address} events={weekendEvents} threshold={savedAlert.threshold} enabled={watch} />}
                <div className={p.cFoot}>
                  <span>
                    Wallet: {r.walletColl.toFixed(4)} {r.spec.collSymbol}
                    {r.lenderClaim > 0 ? ` · Supply claim ${usd(r.lenderClaim)}` : ""} ·{" "}
                    <a
                      href={`${explorerOf(r.spec.chain ?? P.net.chain)}/address/${r.spec.market ?? r.spec.collateral}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: "var(--tx2)" }}
                    >
                      Contract ↗
                    </a>
                  </span>
                  <div className={p.actions}>
                    {!r.isPoolLive && (
                      <Link href={`/app?market=${r.spec.id}&mode=Lend`} className={p.actPrimary}>
                        Supply {r.spec.debtSymbol} →
                      </Link>
                    )}
                    <Link href={`/app?market=${r.spec.id}&act=Deposit`} className={r.isPoolLive && !hasPos ? p.actPrimary : ""}>
                      Deposit {r.spec.collSymbol}
                    </Link>
                    {r.isPoolLive && (
                      <Link href={`/app?market=${r.spec.id}&act=Borrow`}>
                        Borrow {r.spec.debtSymbol}
                      </Link>
                    )}
                    {r.debt > 0 && (
                      <>
                        <Link href={`/app?market=${r.spec.id}&act=Repay`} className={p.actPrimary}>
                          Repay
                        </Link>
                        {!r.spec.chain && <Link href={`/app/routes?preset=repay&mode=live&market=${r.spec.id}&amt=${(r.debt * 1.005).toFixed(2)}`}>
                          Cross-Chain Repay ↗
                        </Link>}
                      </>
                    )}
                    {!r.spec.chain && (r.coll > 0 || r.lenderClaim > 0) && (
                      <Link
                        href={`/app/routes?preset=exit&mode=live&market=${r.spec.id}${
                          r.coll > 0 && r.spec.id === "WETH" ? `&amt=${(Math.floor(r.coll * 1e6) / 1e6).toString()}` : ""
                        }`}
                        className={r.debt === 0 && r.coll > 0 ? p.actPrimary : ""}
                      >
                        Exit to Any Chain ↗
                      </Link>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Position Health Alerts (Telegram & In-App) */}
      <section className={`${p.card} bevel`} style={{ marginTop: 18 }}>
        <div className={p.cHead}>
          <div>
            <h3>Position Health Alerts · Telegram &amp; In-App</h3>
            <small>
              Get notified on Telegram whenever your Health Factor drops to your chosen threshold, with 1-click cross-chain Repay &amp; Top-Up buttons.
            </small>
          </div>
          <div className={p.tags}>
            <em style={alertEnabled ? { color: "var(--lime)", borderColor: "rgba(201,242,122,.4)" } : undefined}>
              {alertEnabled ? "● Active" : "Paused"}
            </em>
            {!botReady && <em className={s.warn}>Set TELEGRAM_BOT_TOKEN</em>}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, padding: "0 2px" }}>
          <label className={s.field} style={{ padding: "10px 12px" }}>
            <div className={s.fTop}>
              <span>HF Alert Threshold</span>
              <span>min 1.05</span>
            </div>
            <div className={s.fRow} style={{ marginTop: 6 }}>
              <input
                inputMode="decimal"
                value={alertHf}
                onChange={(e) => setAlertHf(e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="1.30"
              />
              {["1.15", "1.30", "1.50"].map((presetVal) => (
                <button key={presetVal} type="button" onClick={() => setAlertHf(presetVal)}>
                  {presetVal}
                </button>
              ))}
            </div>
          </label>
          <label className={s.field} style={{ padding: "10px 12px" }}>
            <div className={s.fTop}>
              <span>Telegram Connection</span>
              {P.address ? (
                <a
                  href={`https://t.me/LengoAlertsBot?start=${P.address.toLowerCase()}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "var(--lime)" }}
                >
                  1-Click Connect @LengoAlertsBot ↗
                </a>
              ) : (
                <span>Connect wallet first</span>
              )}
            </div>
            <input
              value={tgChatId}
              onChange={(e) => setTgChatId(e.target.value.trim())}
              placeholder="Click 1-Click Connect above (or paste Chat ID)"
              style={{ width: "100%", background: "none", border: 0, outline: 0, fontFamily: "var(--mono)", fontSize: 13, marginTop: 8, color: "var(--tx)" }}
            />
          </label>
        </div>
        <div className={p.cFoot}>
          <span>
            {P.isConnected
              ? `Monitoring ${P.address?.slice(0, 6)}…${P.address?.slice(-4)} across all 7 isolated markets`
              : "Connect wallet to configure Telegram & In-App alerts"}
          </span>
          <div className={p.actions}>
            <button type="button" onClick={() => setAlertEnabled((v) => !v)} disabled={!P.isConnected || alertSaving}>
              {alertEnabled ? "Disable" : "Enable"}
            </button>
            <button type="button" onClick={() => saveAlert(false)} disabled={!P.isConnected || alertSaving}>
              {alertSaving ? "Saving…" : "Save Alert"}
            </button>
            <button type="button" className={p.actPrimary} onClick={() => saveAlert(true)} disabled={!P.isConnected || alertSaving || !tgChatId}>
              {alertSaving ? "Sending…" : "Send Test Alert →"}
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
