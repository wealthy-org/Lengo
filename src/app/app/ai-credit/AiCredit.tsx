"use client";
import { useEffect, useState } from "react";
import { formatUnits, parseAbiItem, parseUnits, type Address, type Hash } from "viem";
import { MAINNET_MARKETS } from "@/lib/markets";

const borrowedEvent = parseAbiItem("event Borrowed(address indexed account, uint256 assets, uint256 shares)");
import { useAccount, useConnect, usePublicClient, useReadContract, useSwitchChain, useWriteContract } from "wagmi";
import { injected } from "wagmi/connectors";
import { useRouter } from "next/navigation";
import s from "../trade.module.css";
import r from "../routes/routes.module.css";
import { tokenAbi } from "@/lib/abi";
import { MAINNET_USDG, rhMainnet, txUrl } from "@/lib/chain";
import { ensureWalletChain } from "@/lib/walletChain";

const MIN = 1;
const MAX = 500;
const fmt2 = (v: number) => (Math.floor(v * 100) / 100).toFixed(2);
const short = (v: string) => `${v.slice(0, 6)}…${v.slice(-4)}`;

type Borrow = { hash: string; amount: string; symbol: string; market: string; account: string; chainId: number; at: number };
type PayTo = { ok: true; payTo: Address; changed: boolean; checkedAt: string } | { ok: false; error: string };
type Send = { state: "idle" | "sign" | "pending" | "done" | "failed"; hash?: Hash; amount?: string; error?: string };

export default function AiCredit() {
  const { address, chainId, connector, isConnected } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { connect } = useConnect();
  const router = useRouter();
  const { writeContractAsync } = useWriteContract();
  const client = usePublicClient({ chainId: rhMainnet.id });
  const [info, setInfo] = useState<PayTo | null>(null);
  const [borrow, setBorrow] = useState<Borrow | null>(null);
  const [amt, setAmt] = useState("");
  const [ack, setAck] = useState(false);
  const [ackChange, setAckChange] = useState(false);
  const [send, setSend] = useState<Send>({ state: "idle" });

  const bal = useReadContract({
    address: MAINNET_USDG, abi: tokenAbi, functionName: "balanceOf",
    args: address ? [address] : undefined, chainId: rhMainnet.id,
    query: { enabled: !!address, refetchInterval: 15000 },
  });
  const usdg = typeof bal.data === "bigint" ? Number(formatUnits(bal.data, 6)) : 0;

  const loadPayTo = () => {
    setInfo(null);
    fetch("/api/raeto", { cache: "no-store" })
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo({ ok: false, error: "Could not reach the Lengo server." }));
  };
  useEffect(loadPayTo, []);

  useEffect(() => {
    let b: Borrow | null = null;
    try {
      const raw = sessionStorage.getItem("lengo:lastBorrow");
      b = raw ? (JSON.parse(raw) as Borrow) : null;
    } catch { b = null; }
    if (b && address && b.account.toLowerCase() === address.toLowerCase() && b.chainId === rhMainnet.id) { setBorrow(b); return; }
    setBorrow(null);
    if (!address || !client) return;
    // No borrow in this tab: read the wallet's latest Borrowed event on a USDG market from chain.
    let cancelled = false;
    (async () => {
      const markets = MAINNET_MARKETS.filter((m) => m.market && m.debtSymbol === "USDG");
      const head = await client.getBlockNumber();
      for (let i = 0n; i < 8n && !cancelled; i++) {
        const toBlock = head - i * 50_000n;
        const logs = await client.getLogs({
          address: markets.map((m) => m.market!) as Address[],
          event: borrowedEvent,
          args: { account: address },
          fromBlock: toBlock - 49_999n,
          toBlock,
        }).catch(() => []);
        const last = logs[logs.length - 1];
        if (last?.transactionHash) {
          const m = markets.find((x) => x.market!.toLowerCase() === last.address.toLowerCase());
          const blk = await client.getBlock({ blockNumber: last.blockNumber! }).catch(() => null);
          if (!cancelled) setBorrow({ hash: last.transactionHash, amount: formatUnits(last.args.assets ?? 0n, 6), symbol: "USDG", market: m?.pair ?? "Lengo", account: address, chainId: rhMainnet.id, at: blk ? Number(blk.timestamp) * 1000 : Date.now() });
          return;
        }
      }
    })();
    return () => { cancelled = true; };
  }, [address, client]);

  const a = Number(amt);
  const amtErr = !amt ? "" : !(a > 0) ? "Enter an amount." : a < MIN ? `Minimum is ${MIN} USDG.` : a > MAX ? `Maximum is ${MAX} USDG per top up.` : a > usdg ? "More than your USDG balance." : "";
  const ready = info?.ok && isConnected && !!amt && !amtErr && ack && (!info.changed || ackChange) && send.state !== "sign" && send.state !== "pending";

  async function fund() {
    if (!info?.ok || !address || !client || !ready) return;
    if (chainId !== rhMainnet.id) {
      const ok = await ensureWalletChain(rhMainnet, connector, switchChainAsync);
      if (!ok) { setSend({ state: "failed", error: "Switch your wallet to Robinhood Chain." }); return; }
    }
    // Re-check payTo right before signing so a change after page load is caught.
    let payTo = info.payTo;
    try {
      const fresh = (await (await fetch("/api/raeto", { cache: "no-store" })).json()) as PayTo;
      if (!fresh.ok) throw new Error(fresh.error);
      if (fresh.payTo.toLowerCase() !== payTo.toLowerCase()) { setInfo(fresh); setAck(false); setSend({ state: "failed", error: "Raeto's payTo address changed. Review it again before sending." }); return; }
      payTo = fresh.payTo;
    } catch (e) { setSend({ state: "failed", error: (e as Error).message }); return; }

    const amount = amt;
    setSend({ state: "sign", amount });
    try {
      const hash = await writeContractAsync({ address: MAINNET_USDG, abi: tokenAbi, functionName: "transfer", args: [payTo, parseUnits(amount, 6)], chainId: rhMainnet.id });
      setSend({ state: "pending", hash, amount });
      const rc = await client.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (rc.status !== "success") throw new Error("Transfer reverted.");
      setSend({ state: "done", hash, amount });
      setAmt(""); setAck(false); bal.refetch();
    } catch (e) {
      const msg = (e as Error).message || "";
      setSend((p) => ({ ...p, state: "failed", error: /rejected|denied/i.test(msg) ? "Rejected in wallet." : msg.split("\n")[0].slice(0, 160) }));
    }
  }

  const sending = send.state === "sign" || send.state === "pending";
  const status = !info ? "Checking" : !info.ok ? "Blocked" : send.state === "done" ? "Sent" : sending ? "Sending" : "Ready";
  const statusCls = !info ? "" : !info.ok || send.state === "failed" ? s.warn : s.ok;
  const step = send.state === "done" ? 3 : borrow ? 2 : 1;
  const flow = [
    { n: 1, t: "Borrow USDG", d: "Against WETH, BTC or stock tokens", href: "/app?act=Borrow" },
    { n: 2, t: "Fund AI credits", d: "USDG → Raeto, same wallet" },
    { n: 3, t: "Use on Raeto", d: "Sign in with this wallet", href: "https://raeto.cc/console" },
  ];
  const link = (h: string) => <a href={txUrl(h, "mainnet")} target="_blank" rel="noreferrer" style={{ color: "var(--lime)" }}>{short(h)} ↗</a>;

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1>AI Credits</h1>
          <p>Your assets pay for your AI. Borrow USDG on Lengo, then top up AI credit on Raeto from the same wallet.</p>
        </div>
        <span>Experimental · Robinhood Chain 4663</span>
      </div>

      <div className={`${s.frame} bevel`}>
        <aside className={s.list}>
          <div className={s.listHead}><span>Flow</span><b>3 steps</b></div>
          <div style={{ height: 12 }} />
          {flow.map((f) => {
            const body = (
              <>
                <span style={{ width: 26, height: 26, flexShrink: 0, display: "grid", placeItems: "center", border: "1px solid var(--line2)", fontFamily: "var(--mono)", fontSize: 11, color: f.n < step ? "var(--lime)" : "var(--tx3)" }}>{f.n < step ? "✓" : f.n}</span>
                <span><b>{f.t}</b><small>{f.d}</small></span>
              </>
            );
            const cls = `${s.mkt} ${f.n === step ? s.mktOn : ""}`;
            return f.href
              ? <a key={f.n} className={cls} href={f.href} target={f.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" style={{ textDecoration: "none", color: "inherit" }}>{body}</a>
              : <div key={f.n} className={cls}>{body}</div>;
          })}
          <div className={r.journey}>
            <span className={s.k}>How it works</span>
            <em>Two signatures · no contract</em>
            <div><i>1</i>Borrow sends USDG to your wallet</div>
            <div><i>2</i>You send USDG to Raeto&apos;s payTo</div>
            <div><i>3</i>Raeto credits that wallet in ~1 min</div>
            <p>Lengo never holds the USDG. Credit can&apos;t be turned back into USDG.</p>
          </div>
        </aside>

        <section className={s.center}>
          <div className={s.mHead}>
            <div>
              <h2>USDG → Raeto AI credit</h2>
              <p>Robinhood Chain → raeto.cc · plain USDG transfer, no Raeto fee</p>
            </div>
            <div className={s.badges}>
              <span className={info?.ok ? s.active : ""}>{info?.ok ? "payTo verified" : "payTo unchecked"}</span>
              <span>Experimental</span>
            </div>
          </div>

          <div className={s.stats} style={{ gridTemplateColumns: "repeat(5,1fr)" }}>
            <div><span>Provider</span><b>Raeto</b></div>
            <div><span>Asset</span><b>USDG · 4663</b></div>
            <div><span>Fee</span><b>Gas only</b></div>
            <div><span>Arrives</span><b>~1 min</b></div>
            <div><span>Status</span><b className={statusCls}>{status}</b></div>
          </div>

          <div className={s.strip}>
            <span>{info?.ok ? `payTo ${short(info.payTo)} · matches /health treasury` : info ? "payTo check failed" : <span className="skel skel-md" />}</span>
            <span>{info?.ok ? `Checked ${new Date(info.checkedAt).toLocaleTimeString()}` : ""}</span>
          </div>

          <div className={s.viewBody}>
            <div className={r.route}>
              <div className={`${r.node} ${r.mktNode}`}>
                <span>01 · Borrow (Lengo)</span>
                <b>{borrow ? `${borrow.amount} USDG` : "— USDG"}</b>
                <small>{borrow ? borrow.market : "No recent borrow found"}</small>
              </div>
              <div className={r.wire}><i /><em>onchain</em></div>
              <div className={r.node}>
                <span>02 · Your wallet</span>
                <b>{isConnected ? `${fmt2(usdg)} USDG` : "Not connected"}</b>
                <small>{address ? short(address) : "Connect to continue"}</small>
              </div>
              <div className={r.wire}><i /><em>transfer</em></div>
              <div className={`${r.node} ${r.dst}`}>
                <span>03 · Raeto credit</span>
                <b>{send.amount ? `$${send.amount}` : amt && !amtErr ? `$${amt}` : "$—"}</b>
                <small>{send.state === "done" ? "Sent · check Raeto" : "Credited to this wallet"}</small>
              </div>
            </div>

            <div className={r.proofBox}>
              <div className={r.proofHead}>
                <span className={r.proofTitle}>Cycle proof <em>{send.state === "done" ? "complete" : "pending"}</em></span>
                <span className={r.proofMeta}>Both transactions must come from the same wallet</span>
              </div>
              <div className={r.impact} style={{ marginTop: 0, border: 0, gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
                <div><span>Borrowed</span><b>{borrow ? `${borrow.amount} USDG` : "—"}</b><small>Lengo market</small></div>
                <div><span>Borrow tx</span><b>{borrow ? link(borrow.hash) : "—"}</b><small>{borrow ? new Date(borrow.at).toLocaleTimeString() : "not yet"}</small></div>
                <div><span>Sent to Raeto</span><b>{send.amount ? `${send.amount} USDG` : "—"}</b><small>{send.state === "pending" ? "pending" : send.state === "done" ? "confirmed" : "not yet"}</small></div>
                <div><span>Transfer tx</span><b>{send.hash ? link(send.hash) : "—"}</b><small>USDG → payTo</small></div>
              </div>
            </div>

            <p className={r.note}>
              Raeto is an independent service. After sending, <a href="https://raeto.cc/console" target="_blank" rel="noreferrer" style={{ color: "var(--lime)" }}>sign in to Raeto</a> with this wallet to see the credit. Your Lengo loan keeps accruing interest until you repay it.
            </p>
          </div>
        </section>

        <aside className={s.action}>
          <div className={s.mode}>
            <button onClick={() => router.push("/app?act=Borrow")}>Borrow</button>
            <button className={s.mOn}>Fund</button>
          </div>
          <div className={s.aBody} style={{ padding: "18px 20px", gap: 12 }}>
            <span className={s.k}>Live · real funds</span>
            <h3 style={{ fontSize: 23 }}>Fund AI credits</h3>

            {!info ? <p className={s.note}>Checking Raeto&apos;s payment address…</p> : !info.ok ? (
              <p className={`${s.note} ${s.bad}`}>Funding blocked: {info.error} <button className={s.inlineBtn} onClick={loadPayTo}>Retry</button></p>
            ) : (
              <>
                <div className={s.field}>
                  <div className={s.fTop}>
                    <span>You send · RH 4663</span>
                    <span>{isConnected ? `Bal ${fmt2(usdg)}` : "Not connected"}</span>
                  </div>
                  <div className={s.fRow}>
                    <input inputMode="decimal" aria-label="Amount in USDG" value={amt} placeholder="0.00" onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} />
                    <button type="button" disabled={!usdg} onClick={() => setAmt(String(Math.floor(Math.min(usdg, MAX) * 100) / 100))}>Max</button>
                    <span className={s.tok}>USDG</span>
                  </div>
                </div>
                {amtErr && <p className={`${s.note} ${s.bad}`}>{amtErr}</p>}

                <div className={s.sim}>
                  <div><span>Recipient</span><b>Raeto · {short(info.payTo)}</b></div>
                  <div><span>Raeto credit</span><b className={s.ok}>{amt && !amtErr ? `$${amt}` : "—"}</b></div>
                  <div><span>Fee</span><b>Gas only</b></div>
                  <div><span>Limits</span><b>{MIN}–{MAX} USDG</b></div>
                </div>

                {info.changed && (
                  <label className={s.note} style={{ display: "flex", gap: 8, color: "var(--red)", lineHeight: 1.5 }}>
                    <input type="checkbox" checked={ackChange} onChange={(e) => setAckChange(e.target.checked)} />
                    Raeto&apos;s address changed since Lengo last reviewed it. Confirm it with Raeto first.
                  </label>
                )}
                <label className={s.sessionCard} style={{ flexDirection: "row", gap: 10, cursor: "pointer" }}>
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} style={{ marginTop: 2 }} />
                  <span className={s.sessionBody}>USDG goes to Raeto, not Lengo. It becomes AI credit for this wallet and can&apos;t be turned back into USDG. Lengo can&apos;t reverse it.</span>
                </label>

                <button className={s.cta} disabled={isConnected ? !ready : false} onClick={isConnected ? fund : () => connect({ connector: injected() })}>
                  {!isConnected ? "Connect wallet" : send.state === "sign" ? "Confirm in wallet…" : send.state === "pending" ? "Sending…" : "Fund AI credits"}
                </button>
                {send.state === "failed" && <p className={`${s.note} ${s.bad}`}>{send.error}</p>}
                {send.state === "done" && (
                  <p className={`${s.note} ${s.ok}`}>Sent. Credit usually lands in about a minute. <a href="https://raeto.cc/console" target="_blank" rel="noreferrer" className={s.inlineBtn}>Open Raeto ↗</a></p>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
