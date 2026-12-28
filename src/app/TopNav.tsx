"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { injected } from "wagmi/connectors";
import { DEPLOYMENTS, type NetworkMode } from "@/lib/chain";
import { useMarketChain, useNetwork } from "@/lib/useNetwork";
import { ensureWalletChain } from "@/lib/walletChain";
import { WalletBrandIcon, type WalletBrandId } from "./WalletIcons";
import s from "./app/app.module.css";

const baseNav = [
  { href: "/app", label: "Markets" },
  { href: "/app/positions", label: "Positions" },
  { href: "/app/routes", label: "Routes" },
  { href: "/app/ai-credit", label: "AI Credits", mainnetOnly: true },
  { href: "/app/activity", label: "Activity" },
  { href: "/receipts", label: "Receipts" },
  { href: "/faucet", label: "Faucet", testnetOnly: true },
  { href: "/docs", label: "Docs" },
];

type EIP6963ProviderInfo = {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
};

type EIP6963ProviderDetail = {
  info: EIP6963ProviderInfo;
  provider: unknown;
};

type WalletOption = {
  id: WalletBrandId;
  name: string;
  subtitle: string;
  downloadUrl: string;
  topRecommended?: boolean;
  featuredBitget?: boolean;
  matchRdns: string[];
  matchNames: string[];
};

const WALLET_CATALOG: WalletOption[] = [
  {
    id: "bitget",
    name: "Bitget Wallet",
    subtitle: "Multi-chain EVM & Solana · SwapX & DApp Center",
    downloadUrl: "https://web3.bitget.com/en/wallet-download",
    topRecommended: true,
    featuredBitget: true,
    matchRdns: ["com.bitget.web3", "com.bitkeep"],
    matchNames: ["bitget", "bitkeep"],
  },
  {
    id: "rabby",
    name: "Rabby Wallet",
    subtitle: "Security-first EVM wallet with pre-sign simulation",
    downloadUrl: "https://rabby.io",
    topRecommended: true,
    matchRdns: ["io.rabby"],
    matchNames: ["rabby"],
  },
  {
    id: "phantom",
    name: "Phantom",
    subtitle: "Robinhood Chain EVM & Solana cross-chain wallet",
    downloadUrl: "https://phantom.com/download",
    topRecommended: true,
    matchRdns: ["app.phantom"],
    matchNames: ["phantom"],
  },
  {
    id: "metamask",
    name: "MetaMask",
    subtitle: "Standard EVM browser extension & mobile wallet",
    downloadUrl: "https://metamask.io/download/",
    matchRdns: ["io.metamask", "io.metamask.flask"],
    matchNames: ["metamask"],
  },
  {
    id: "okx",
    name: "OKX Wallet",
    subtitle: "Multi-chain Web3 EVM & non-EVM portal",
    downloadUrl: "https://www.okx.com/web3",
    matchRdns: ["com.okex.wallet"],
    matchNames: ["okx"],
  },
  {
    id: "coinbase",
    name: "Coinbase Wallet",
    subtitle: "Self-custody EVM & Base ecosystem wallet",
    downloadUrl: "https://www.coinbase.com/wallet/downloads",
    matchRdns: ["com.coinbase.wallet"],
    matchNames: ["coinbase"],
  },
];

export default function TopNav() {
  const path = usePathname();
  const net = useNetwork();
  const marketChain = useMarketChain();
  const { address, isConnected, chainId, connector } = useAccount();
  const { connectors, connectAsync, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();
  const [mounted, setMounted] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [eipProviders, setEipProviders] = useState<EIP6963ProviderDetail[]>([]);
  const [legacyFlags, setLegacyFlags] = useState({ bitget: false, rabby: false, phantom: false, metamask: false, okx: false, coinbase: false, any: false });
  const [walletErr, setWalletErr] = useState<string | null>(null);
  const autoAttemptedRef = useRef<string>("");
  const menuRef = useRef<HTMLDivElement>(null);

  // Discover all installed browser wallets via EIP-6963 + legacy window globals
  useEffect(() => {
    setMounted(true);
    if (typeof window === "undefined") return;

    const discovered = new Map<string, EIP6963ProviderDetail>();
    const onAnnounce = (ev: Event) => {
      const custom = ev as CustomEvent<EIP6963ProviderDetail>;
      const detail = custom.detail;
      if (detail?.info?.rdns || detail?.info?.uuid) {
        const key = detail.info.rdns || detail.info.uuid;
        discovered.set(key, detail);
        setEipProviders(Array.from(discovered.values()));
      }
    };

    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));

    const w = window as unknown as Record<string, unknown>;
    const bitkeep = w.bitkeep as { ethereum?: unknown } | undefined;
    const phantom = w.phantom as { ethereum?: unknown } | undefined;
    const rabby = w.rabby as unknown;
    const okxwallet = w.okxwallet as unknown;
    const eth = w.ethereum as Record<string, unknown> | undefined;

    setLegacyFlags({
      bitget: Boolean(bitkeep?.ethereum || eth?.isBitKeep || eth?.isBitgetWallet),
      rabby: Boolean(rabby || eth?.isRabby),
      phantom: Boolean(phantom?.ethereum || eth?.isPhantom),
      metamask: Boolean(eth?.isMetaMask),
      okx: Boolean(okxwallet || eth?.isOKExWallet || eth?.isOkxWallet),
      coinbase: Boolean(eth?.isCoinbaseWallet || w.coinbaseWalletExtension),
      any: Boolean(eth),
    });

    const onOpenModal = () => setWalletModalOpen(true);
    window.addEventListener("lengo:open-wallet-modal", onOpenModal);
    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      window.removeEventListener("lengo:open-wallet-modal", onOpenModal);
    };
  }, []);

  // Re-trigger EIP-6963 scan when modal opens so newly enabled extensions appear immediately
  useEffect(() => {
    if (walletModalOpen && typeof window !== "undefined") {
      window.dispatchEvent(new Event("eip6963:requestProvider"));
    }
  }, [walletModalOpen]);

  // Close network dropdown on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  // Clear switching spinner immediately once wallet reports the target chain
  useEffect(() => {
    if (chainId === net.chain.id && switching) setSwitching(false);
  }, [chainId, net.chain.id, switching]);

  // AUTO-SWITCH wallet whenever connected on a different chain than the active network
  useEffect(() => {
    if (!mounted || !isConnected || !address) return;
    if (chainId === net.chain.id || chainId === marketChain?.id) return;
    const key = `${address.toLowerCase()}:${net.chain.id}`;
    if (autoAttemptedRef.current === key) return;
    // Short delay so a deep link to a Base market can register its chain first.
    const start = setTimeout(() => {
      autoAttemptedRef.current = key;
      setSwitching(true);
      const timer = setTimeout(() => setSwitching(false), 6000);
      ensureWalletChain(net.chain, connector, switchChainAsync).finally(() => {
        clearTimeout(timer);
        setSwitching(false);
      });
    }, 400);
    return () => clearTimeout(start);
  }, [mounted, isConnected, address, chainId, net.chain, marketChain, connector, switchChainAsync]);

  const wrong = mounted && isConnected && chainId !== net.chain.id && chainId !== marketChain?.id;
  const short = address ? address.slice(0, 6) + "…" + address.slice(-4) : null;
  const label = !mounted
    ? "Connect"
    : isConnected
      ? short
      : isPending
        ? "Connecting…"
        : error
          ? "Connect"
          : "Connect";

  const nav = baseNav.filter((n) => (!("testnetOnly" in n) || net.mode === "testnet") && (!("mainnetOnly" in n) || net.mode === "mainnet"));
  const chainTitle = net.mode === "mainnet" ? "RH Mainnet" : "RH Testnet";

  function onConnectClick() {
    setWalletErr(null);
    setWalletModalOpen(true);
  }

  function findEip6963ForOption(opt: WalletOption): EIP6963ProviderDetail | undefined {
    return eipProviders.find(
      (p) =>
        opt.matchRdns.includes(p.info.rdns.toLowerCase()) ||
        opt.matchNames.some((n) => p.info.name.toLowerCase().includes(n))
    );
  }

  function isOptionInstalled(opt: WalletOption): boolean {
    if (findEip6963ForOption(opt)) return true;
    const wagmiMatch = connectors.find(
      (c) =>
        opt.matchRdns.includes(c.id.toLowerCase()) ||
        opt.matchNames.some((n) => c.name.toLowerCase().includes(n))
    );
    if (wagmiMatch && wagmiMatch.id !== "injected" && wagmiMatch.id !== "metaMask" && wagmiMatch.id !== "phantom" && wagmiMatch.id !== "bitKeep") {
      return true;
    }
    if (opt.id === "bitget") return legacyFlags.bitget;
    if (opt.id === "rabby") return legacyFlags.rabby;
    if (opt.id === "phantom") return legacyFlags.phantom;
    if (opt.id === "metamask") return legacyFlags.metamask;
    if (opt.id === "okx") return legacyFlags.okx;
    if (opt.id === "coinbase") return legacyFlags.coinbase;
    return false;
  }

  async function connectOption(opt: WalletOption, customEip?: EIP6963ProviderDetail) {
    setWalletErr(null);
    const eip = customEip ?? findEip6963ForOption(opt);
    const installed = Boolean(eip) || isOptionInstalled(opt);

    if (!installed) {
      window.open(opt.downloadUrl, "_blank", "noopener,noreferrer");
      setWalletErr(`${opt.name} extension not detected — opened official download page.`);
      return;
    }

    try {
      // 1. Prefer Wagmi's native EIP-6963 discovered connector if available (keeps wagmi state & icon synced)
      const wagmiEipConnector = connectors.find(
        (c) =>
          (eip && (c.id.toLowerCase() === eip.info.rdns.toLowerCase() || c.name.toLowerCase() === eip.info.name.toLowerCase())) ||
          opt.matchRdns.includes(c.id.toLowerCase())
      );

      // 2. Otherwise build a targeted connector directly bound to this wallet's isolated EIP-6963 or window provider
      const w = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : {};
      const specificProvider =
        eip?.provider ??
        (opt.id === "bitget"
          ? (w.bitkeep as { ethereum?: unknown } | undefined)?.ethereum ?? w.ethereum
          : opt.id === "phantom"
            ? (w.phantom as { ethereum?: unknown } | undefined)?.ethereum ?? w.ethereum
            : opt.id === "rabby"
              ? w.rabby ?? w.ethereum
              : opt.id === "okx"
                ? w.okxwallet ?? w.ethereum
                : w.ethereum);

      const chosenConnector =
        wagmiEipConnector ??
        (specificProvider
          ? injected({
              target: () => ({
                id: eip?.info.rdns || opt.id,
                name: eip?.info.name || opt.name,
                provider: specificProvider as never,
              }),
            })
          : injected());

      if (isConnected) {
        autoAttemptedRef.current = "";
        disconnect();
      }
      const res = await connectAsync({ connector: chosenConnector, chainId: net.chain.id });
      setWalletModalOpen(false);
      if (res.chainId !== net.chain.id) {
        setSwitching(true);
        await ensureWalletChain(net.chain, undefined, switchChainAsync);
      }
    } catch (e) {
      const msg = (e as Error)?.message || "Connection cancelled";
      if (!/rejected|denied|cancel/i.test(msg)) {
        setWalletErr(msg.split("\n")[0].slice(0, 110));
      }
    } finally {
      setSwitching(false);
    }
  }

  async function onPickNetwork(nextMode: NetworkMode) {
    setMenuOpen(false);
    net.setMode(nextMode);
    const target = DEPLOYMENTS[nextMode].chain;
    if (isConnected && chainId !== target.id) {
      autoAttemptedRef.current = `${(address ?? "").toLowerCase()}:${target.id}`;
      setSwitching(true);
      await ensureWalletChain(target, connector, switchChainAsync);
      setSwitching(false);
    }
  }

  async function onChainButtonClick() {
    setMenuOpen((o) => !o);
    if (wrong && !switching) {
      setSwitching(true);
      await ensureWalletChain(net.chain, connector, switchChainAsync);
      setSwitching(false);
    }
  }

  // Any extra EIP-6963 wallets installed in the browser that aren't in WALLET_CATALOG (e.g., Brave, Trust, Rainbow, Zerion)
  const extraEipWallets = eipProviders.filter(
    (p) =>
      !WALLET_CATALOG.some(
        (opt) =>
          opt.matchRdns.includes(p.info.rdns.toLowerCase()) ||
          opt.matchNames.some((n) => p.info.name.toLowerCase().includes(n))
      )
  );

  const topThreeWallets = WALLET_CATALOG.slice(0, 3);
  const moreWallets = WALLET_CATALOG.slice(3);
  const installedCount =
    WALLET_CATALOG.filter((w) => isOptionInstalled(w)).length + extraEipWallets.length;

  return (
    <header className={s.top}>
      <Link href="/" className={s.brand}>
        <Image src="/logo-mark.png" alt="" width={24} height={24} /> LENGO
      </Link>
      <nav className={s.nav}>
        {nav.map((n) => (
          <Link key={n.label} href={n.href} className={path === n.href ? s.on : ""} aria-current={path === n.href ? "page" : undefined}>
            {n.label}
          </Link>
        ))}
      </nav>
      <div className={s.right}>
        <a className={s.social} href="https://x.com/lengoapp" target="_blank" rel="noreferrer" aria-label="Lengo on X" title="@lengoapp on X">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.5-7.2L4.5 22H1.4l8.1-9.3L1 2h7.2l5 6.6L18.9 2Zm-1.1 18h1.7L7.3 3.9H5.5L17.8 20Z" />
          </svg>
        </a>
        <div className={s.chainWrap} ref={menuRef}>
          <button
            type="button"
            className={s.chain}
            title={`${net.chain.name} · ${net.chain.id}`}
            onClick={onChainButtonClick}
          >
            <span className={s.chainIco}>
              <Image src="/logo-mark.png" alt="" width={16} height={16} />
            </span>
            <span>{chainTitle}</span> <i>▾</i>
          </button>
          {menuOpen && (
            <div className={s.chainMenu} role="menu">
              <button
                type="button"
                role="menuitem"
                className={`${s.chainOpt} ${net.mode === "mainnet" ? s.chainOptOn : ""}`}
                onClick={() => onPickNetwork("mainnet")}
              >
                <span>● RH Mainnet <small>(Live)</small></span>
                <small>4663</small>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`${s.chainOpt} ${net.mode === "testnet" ? s.chainOptOn : ""}`}
                onClick={() => onPickNetwork("testnet")}
              >
                <span>● RH Testnet</span>
                <small>46630</small>
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          className={`${s.connect} ${mounted && isConnected ? s.connected : ""}`}
          title={isConnected ? "Switch or Disconnect Wallet" : `Connect wallet (${chainTitle})`}
          onClick={onConnectClick}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="3" y="6" width="18" height="13" rx="1" />
            <path d="M3 10h18M16 14.5h2" />
          </svg>
          {label}
        </button>
      </div>

      {mounted && walletModalOpen && createPortal(
        <div
          className={s.wOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Connect Wallet"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWalletModalOpen(false);
          }}
        >
          <div className={`${s.wModal} bevel`}>
            <div className={s.wHead}>
              <div>
                <span><i />{net.chain.name} · Chain {net.chain.id}</span>
                <h3>Connect Wallet</h3>
                <p>EIP-6963 multi-wallet discovery — click any installed wallet to connect directly.</p>
              </div>
              <button type="button" className={s.wClose} onClick={() => setWalletModalOpen(false)} aria-label="Close">
                ×
              </button>
            </div>

            {mounted && isConnected && address && (
              <div className={s.wActiveBar}>
                <span>
                  Active: <b>{address.slice(0, 8)}…{address.slice(-6)}</b>
                  {connector?.name ? ` (${connector.name})` : ""}
                </span>
                <button
                  type="button"
                  className={s.wDiscBtn}
                  onClick={() => {
                    autoAttemptedRef.current = "";
                    disconnect();
                    setWalletModalOpen(false);
                  }}
                >
                  Disconnect
                </button>
              </div>
            )}

            <div className={s.wList}>
              <div className={s.wSectionRow}>
                <span>Top 3 Recommended Wallets</span>
                <em>{installedCount} Installed in Browser</em>
              </div>

              {topThreeWallets.map((opt) => {
                const eip = findEip6963ForOption(opt);
                const installed = Boolean(eip) || isOptionInstalled(opt);
                return (
                  <div
                    key={opt.id}
                    className={`${s.wCard} ${opt.featuredBitget ? s.wCardFeatured : installed ? s.wCardInstalled : ""}`}
                    onClick={() => connectOption(opt, eip)}
                  >
                    <div className={s.wInfo}>
                      <WalletBrandIcon id={opt.id} customIcon={eip?.info.icon} size={38} />
                      <div className={s.wText}>
                        <div className={s.wTitleRow}>
                          <b>{eip?.info.name || opt.name}</b>
                          {opt.featuredBitget ? (
                            <span className={s.wBadgeRec}>Recommended</span>
                          ) : (
                            <span className={s.wBadgeTop}>Top Pick</span>
                          )}
                          {installed && (
                            <span className={s.wBadgeDet}>
                              <i />Installed
                            </span>
                          )}
                        </div>
                        <small>{opt.subtitle}</small>
                      </div>
                    </div>
                    <div className={s.wActions} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className={s.wConnectBtn}
                        disabled={isPending}
                        onClick={() => connectOption(opt, eip)}
                      >
                        {isPending ? "…" : installed ? "Connect →" : "Connect"}
                      </button>
                      {(opt.featuredBitget || !installed) && (
                        <a
                          href={opt.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={s.wDlLink}
                          title={`Download ${opt.name}`}
                        >
                          Download ↗
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className={s.wSectionRow} style={{ marginTop: 6 }}>
                <span>More Supported Wallets</span>
                <span>EIP-6963 / EIP-1193</span>
              </div>

              {moreWallets.map((opt) => {
                const eip = findEip6963ForOption(opt);
                const installed = Boolean(eip) || isOptionInstalled(opt);
                return (
                  <div
                    key={opt.id}
                    className={`${s.wCard} ${installed ? s.wCardInstalled : ""}`}
                    onClick={() => connectOption(opt, eip)}
                  >
                    <div className={s.wInfo}>
                      <WalletBrandIcon id={opt.id} customIcon={eip?.info.icon} size={38} />
                      <div className={s.wText}>
                        <div className={s.wTitleRow}>
                          <b>{eip?.info.name || opt.name}</b>
                          {installed && (
                            <span className={s.wBadgeDet}>
                              <i />Installed
                            </span>
                          )}
                        </div>
                        <small>{opt.subtitle}</small>
                      </div>
                    </div>
                    <div className={s.wActions} onClick={(e) => e.stopPropagation()}>
                      {installed ? (
                        <button
                          type="button"
                          className={s.wConnectBtn}
                          disabled={isPending}
                          onClick={() => connectOption(opt, eip)}
                        >
                          {isPending ? "…" : "Connect →"}
                        </button>
                      ) : (
                        <a
                          href={opt.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={s.wDlLink}
                        >
                          Get ↗
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}

              {extraEipWallets.map((p) => {
                const pseudoOpt: WalletOption = {
                  id: "generic",
                  name: p.info.name,
                  subtitle: `Detected browser wallet (${p.info.rdns})`,
                  downloadUrl: "#",
                  matchRdns: [p.info.rdns.toLowerCase()],
                  matchNames: [p.info.name.toLowerCase()],
                };
                return (
                  <div
                    key={p.info.uuid || p.info.rdns}
                    className={`${s.wCard} ${s.wCardInstalled}`}
                    onClick={() => connectOption(pseudoOpt, p)}
                  >
                    <div className={s.wInfo}>
                      <WalletBrandIcon id="generic" customIcon={p.info.icon} size={38} />
                      <div className={s.wText}>
                        <div className={s.wTitleRow}>
                          <b>{p.info.name}</b>
                          <span className={s.wBadgeDet}>
                            <i />Installed
                          </span>
                        </div>
                        <small>Detected EIP-6963 browser extension</small>
                      </div>
                    </div>
                    <div className={s.wActions} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className={s.wConnectBtn}
                        disabled={isPending}
                        onClick={() => connectOption(pseudoOpt, p)}
                      >
                        {isPending ? "…" : "Connect →"}
                      </button>
                    </div>
                  </div>
                );
              })}

              {walletErr && (
                <div style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--amber)", padding: "4px 4px 0" }}>
                  ● {walletErr}
                </div>
              )}
            </div>

            <div className={s.wFoot}>
              <span>New to Bitget Wallet?</span>
              <a href="https://web3.bitget.com/en/wallet-download" target="_blank" rel="noreferrer">
                Download Bitget Wallet (Extension / Mobile) ↗
              </a>
            </div>
          </div>
        </div>,
        document.body
      )}
    </header>
  );
}
