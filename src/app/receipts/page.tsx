"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import s from "../app/trade.module.css";
import r from "./receipts.module.css";

type ProofLink = {
  k: string;
  label: string;
  url: string;
};

type ReceiptRow = {
  id: string;
  section: "security" | "features" | "payouts";
  tag: string;
  what: string;
  sub: string;
  date: string;
  chain: string;
  block?: string;
  links: ProofLink[];
};

const RH_TX = "https://robinhoodchain.blockscout.com/tx/";
const RH_ADDR = "https://robinhoodchain.blockscout.com/address/";
const NI_TX = "https://explorer.near-intents.org/transactions/";

const RECEIPTS: ReceiptRow[] = [
  // ── 01 · HEY REVIEW FIXES (M-1 & L-2) ───────────────────────────────────
  {
    id: "m1-handoff",
    section: "security",
    tag: "M-1 · Timelock",
    what: "ChainlinkOracle Ownership Handoff to 48h Timelock",
    sub: "minDelay = 172,800s",
    date: "2026-11-29 09:33",
    chain: "RHC (4663)",
    block: "#125,649,037",
    links: [
      { k: "Deploy", label: "0xde7f…3a08", url: `${RH_TX}0xde7fdd5074463cc5f96ab7dba34ff671b8b962a6e35a7e9cbc44f3e8e4c83a08` },
      { k: "Xfer", label: "0x3bb6…370f", url: `${RH_TX}0x3bb606b1baf533c0ebc07b0f2c9e60a66e0d7b0dac475211258d8c1cd1ed370f` },
      { k: "Exec", label: "0x61b9…57b7", url: `${RH_TX}0x61b98326119ff14ef44e12af7ff47571c073f3e1fb55963264e7c103a01857b7` },
    ],
  },
  {
    id: "l2-heartbeat",
    section: "security",
    tag: "L-2 · Heartbeat",
    what: "WETH & USDe Feed Staleness Aligned to 90,000s",
    sub: "24h Chainlink + 1h buffer",
    date: "2026-11-29 09:33",
    chain: "RHC (4663)",
    block: "#125,648,921",
    links: [
      { k: "WETH", label: "0xc24e…b7ee", url: `${RH_TX}0xc24e942895d3afa8afe86549a1cf170937080032a9195b0299f73e2cd8f1b7ee` },
      { k: "USDe", label: "0xd5bd…9d25", url: `${RH_TX}0xd5bda680d35dbb2e91978ea75f36f8c5d26a927bea470f272e78005fb73d9d25` },
      { k: "Oracle", label: "0xAc89…c6da", url: `${RH_ADDR}0xAc892397986B84ff42894739F05fE884D1D4c6da` },
    ],
  },

  // ── 02 · SHIPPED FEATURES (STOCK LOAN, SUPPLY, BORROW, REPAY, SEEDS) ────
  {
    id: "feat-xchain-collateral",
    section: "features",
    tag: "Cross-Coll",
    what: "Cross-Chain Collateral (0.014 SOL → WETH → Borrow USDG)",
    sub: "Solana → WETH/USDG",
    date: "2026-12-01 14:25",
    chain: "Solana → RHC",
    block: "#127,405,450",
    links: [
      { k: "1Click", label: "BLnU…mm5u", url: `${NI_TX}BLnUz9dGLXqo47QhYGT4khgJotmJgxA1RnVSMPCjmm5u` },
      { k: "Lock", label: "0x5e55…60f6", url: `${RH_TX}0x5e550b7735b29e0558d878e98b0807eea9db322ce72c0577e9840862b95160f6` },
      { k: "Borrow", label: "0x3508…caa0", url: `${RH_TX}0x35088cbdefaf9f738ef95bb9227195a6123f4e2396abdc61747153a22ae6caa0` },
    ],
  },
  {
    id: "feat-stock-payout",
    section: "features",
    tag: "RWA + Payout",
    what: "Stock-Backed Loan + 1Click Base Payout (NVDA → 0.1971 USDC)",
    sub: "NVDA/USDG → Base",
    date: "2026-12-01 13:48",
    chain: "RHC → Base",
    block: "#127,383,056",
    links: [
      { k: "Borrow", label: "0x6545…2810", url: `${RH_TX}0x6545071199624ba36e1c40297f2980b21120458a75a0871f711c503f208a2810` },
      { k: "1Click", label: "0x74b6…DA87", url: `${NI_TX}0x74b6c6ecE62f8dFe8da2AeA9e84A28d128BDDA87` },
      { k: "BASE", label: "0xf722…41ad", url: "https://basescan.org/tx/0xf7225aa98d2446d630791e9f2c4896d00536e526a784d80a9ad3ba95f53b41ad" },
    ],
  },
  {
    id: "feat-stock-loan",
    section: "features",
    tag: "Stock Loan",
    what: "First Stock-Backed Loan (0.0036 NVDA → 0.20 USDG)",
    sub: "NVDA/USDG Market",
    date: "2026-11-30 17:53",
    chain: "RHC (4663)",
    block: "#126,708,484",
    links: [
      { k: "Lock", label: "0x894b…8650", url: `${RH_TX}0x894bd618a70c268ee8c81040eb93e75c6a933dec3ce19e366cc0a0df22868650` },
      { k: "Borrow", label: "0x25e8…18f3", url: `${RH_TX}0x25e833ef9a3f0023e482083921945fce3574341ec44670a5e3f9b1e07eed18f3` },
      { k: "Repay", label: "0xe71b…f818", url: `${RH_TX}0xe71b7451aa3cee684137e96355a17f568e96cce24014c05d120ba0c18ae3f818` },
    ],
  },
  {
    id: "feat-pool-supply",
    section: "features",
    tag: "Pool Supply",
    what: "Cross-Chain Community Pool Supply (0.25 + 0.13 USDG)",
    sub: "2 Lenders · WETH/USDG",
    date: "2026-11-28 14:57",
    chain: "RHC (4663)",
    block: "#125,097,052",
    links: [
      { k: "Sup 1", label: "0xcf2e…5c85", url: `${RH_TX}0xcf2e76b91b2d4cc024616ce3accaecba8743ccc4ef022aff40c9639ec4e25c85` },
      { k: "Sup 2", label: "0x970c…a046", url: `${RH_TX}0x970c967609fa3983467ebd3e781126dee2dadfa380151f266d219227a931a046` },
      { k: "Appr", label: "0x0472…0112", url: `${RH_TX}0x04723328d50ba9902b87d03833a14a31bb29f8758d18c302c237ae5e16990112` },
    ],
  },
  {
    id: "feat-xchain-repay",
    section: "features",
    tag: "Cross-Repay",
    what: "Cross-Chain Debt Repay & Collateral Exit",
    sub: "SOL → USDG → 0.0010 WETH",
    date: "2026-11-26 08:24",
    chain: "Solana → RHC",
    block: "#123,537,392",
    links: [
      { k: "1Click", label: "Tzb8…jFN9", url: `${NI_TX}Tzb8ET9kjsEBR95A4qC35FXzJsWpuaCgE9wKaoajFN9` },
      { k: "Repay", label: "0x88a0…44c8", url: `${RH_TX}0x88a0e4bfdfa2b444d205b3f8b125afab714346d86a864451e5a36aa8e55844c8` },
      { k: "Exit", label: "0x563d…b41f", url: `${RH_TX}0x563d35bd6f8dbb8e56c1029e04dda04f164b2ba1bdd893e216d22195b6aab41f` },
    ],
  },
  {
    id: "feat-core-loan",
    section: "features",
    tag: "Core Lending",
    what: "First Mainnet WETH/USDG Loan Lifecycle",
    sub: "Deposit · Borrow · Repay",
    date: "2026-11-25 02:24",
    chain: "RHC (4663)",
    block: "#122,705,021",
    links: [
      { k: "Lock", label: "0x4ff7…6b98", url: `${RH_TX}0x4ff7f8d8c6c72ede29a11b76ffddca948c662f57d4eb220a8e34654fde9d6b98` },
      { k: "Borrow", label: "0x5735…5f4d", url: `${RH_TX}0x57356f96ef1e9bebc9345de9530628c919faf2f9348c082f83b62cb240435f4d` },
      { k: "Repay", label: "0xabdb…5bcb", url: `${RH_TX}0xabdb082cf3c0fd5fd1875f616b0b4fa3b71bd7f3ac811157edffd4ad32725bcb` },
    ],
  },
  {
    id: "feat-inflow",
    section: "features",
    tag: "Inflow + Seed",
    what: "1Click Inbound Collateral & WETH Pool Seeding",
    sub: "4.00 USDG Base Seed",
    date: "2026-11-25 02:05",
    chain: "Solana → RHC",
    block: "#122,693,997",
    links: [
      { k: "1Click", label: "8odb…vUpT", url: `${NI_TX}8odbSG4R97vEiRf1kS6TkiGUw6SzEqBKzEAdoxqxvUpT` },
      { k: "Seed 1", label: "0x0488…f0d7", url: `${RH_TX}0x04887e2dd03391090f3f90eb170bba562955d76122e24bdafb2fbf73f715f0d7` },
      { k: "Seed 2", label: "0xc183…115d", url: `${RH_TX}0xc183664bdcbcf7ea5eb6b638407e79f3285e210f34f9f5927c5ccf69571c115d` },
    ],
  },
  {
    id: "feat-seeds-rwa",
    section: "features",
    tag: "RWA Seeds",
    what: "Isolated Stock Market Seeds (NVDA · TSLA · AAPL)",
    sub: "3 Equity Pools Live",
    date: "2026-11-26 08:03",
    chain: "RHC (4663)",
    block: "#123,528,546",
    links: [
      { k: "NVDA", label: "0x7b06…89f6", url: `${RH_TX}0x7b06c10988cac806a4ef2834f8fcd5dba28f67cfd61796f93b006ab6f3ab89f6` },
      { k: "TSLA", label: "0x3ba9…352b", url: `${RH_TX}0x3ba93b6139f3be8c253c9b3a678bfaa2f084dbbb617bfa01980aeec24f24352b` },
      { k: "AAPL", label: "0xefce…5ec7", url: `${RH_TX}0xefce4d41320bf3d7175043d6dbfbe0720c7f18390bd3b36db2b08922bed05ec7` },
    ],
  },
  {
    id: "feat-seeds-crypto",
    section: "features",
    tag: "Crypto Seeds",
    what: "Isolated Crypto Market Seeds (cbBTC · WBTC · USDe)",
    sub: "3 Crypto Pools Live",
    date: "2026-11-27 06:54",
    chain: "RHC (4663)",
    block: "#124,065,694",
    links: [
      { k: "cbBTC", label: "0xdb80…e0fa", url: `${RH_TX}0xdb808435bd3f9dac585e9658ba6c0cc331902b9e515f29a605e574de9853e0fa` },
      { k: "WBTC", label: "0x5d55…b81f", url: `${RH_TX}0x5d55c1ad35e0986b3e7db7b0e648f037823b0eac714faa3376af039f7cc1b81f` },
      { k: "USDe", label: "0xb035…8b63", url: `${RH_TX}0xb035a9c29b5ac2906007f2a05cf6822d3845de29e92e145d78d5f2db15748b63` },
    ],
  },

  // ── 03 · CROSS-CHAIN PAYOUTS PER CHAIN (5 CHAINS) ───────────────────────
  {
    id: "pay-sol",
    section: "payouts",
    tag: "Payout · SOL",
    what: "1.00 USDG → 0.8063 USDC",
    sub: "Solana Mainnet",
    date: "2026-11-26 05:34",
    chain: "RHC → Solana",
    block: "#123,473,713",
    links: [
      { k: "RH", label: "0xc668…9644", url: `${RH_TX}0xc6684d3643a3d0378129c7b2ed80de1f44851e8ae71d4dcbb520b52016d09644` },
      { k: "1Click", label: "0x0D65…6283", url: `${NI_TX}0x0D650Ee3D0961B376a9b90fB12e5fE0BD9D46283` },
      { k: "SOL", label: "PWUk…RUwV", url: "https://solscan.io/tx/PWUk1xC3DdzyGvPZu9rVviDkj1EpNapzftXxjWPWwpfdFf6PyRMAWkmZqWbp8oCgk4jhuJFDgqz8pRzZV77RUwV" },
    ],
  },
  {
    id: "pay-base",
    section: "payouts",
    tag: "Payout · BASE",
    what: "0.30 USDG → 0.2965 USDC",
    sub: "Base Mainnet",
    date: "2026-11-26 08:12",
    chain: "RHC → Base",
    block: "#123,532,715",
    links: [
      { k: "RH", label: "0xa484…a7f0", url: `${RH_TX}0xa484f312f7419d09f0d64fd85bcaff29394ed072d53603c510f2d523cf77a7f0` },
      { k: "1Click", label: "0x0cC2…2E3d", url: `${NI_TX}0x0cC24E339540688717D23c86fE2783e3DD7C2E3d` },
      { k: "BASE", label: "0x7e4f…cd0d", url: "https://basescan.org/tx/0x7e4f2eb4a67b2e083993793c4154ce34a23781d6f03e1b866b5e3e78b4c2cd0d" },
    ],
  },
  {
    id: "pay-arb",
    section: "payouts",
    tag: "Payout · ARB",
    what: "0.15 USDG → 0.1443 USDC",
    sub: "Arbitrum One",
    date: "2026-11-28 05:25",
    chain: "RHC → Arbitrum",
    block: "#124,802,355",
    links: [
      { k: "RH", label: "0x832a…ade9", url: `${RH_TX}0x832a5e0007347a459b47a1ab56a3dfdb0f9712d09a5802a4d7ef2d1c4118ade9` },
      { k: "1Click", label: "0xD1c6…f669", url: `${NI_TX}0xD1c6F77F9c2E22A9B3Cf77972d7B2d20e926f669` },
      { k: "ARB", label: "0xab62…5ba9", url: "https://arbiscan.io/tx/0xab62778d215835734109129fde86f2dc9f0e2ce43259cddd27f320ab175a5ba9" },
    ],
  },
  {
    id: "pay-bnb",
    section: "payouts",
    tag: "Payout · BNB",
    what: "0.15 USDG → 0.1396 USDT",
    sub: "BNB Smart Chain",
    date: "2026-11-28 05:25",
    chain: "RHC → BNB",
    block: "#124,802,385",
    links: [
      { k: "RH", label: "0x8794…01fd", url: `${RH_TX}0x879485a80206d2a005e312d9bfb1ff3257ad40261548f7b146abf0d06abb01fd` },
      { k: "1Click", label: "0x581D…02c5", url: `${NI_TX}0x581D10cae02143f5051259C350BC55b8083302c5` },
      { k: "BNB", label: "0xb13b…99d6", url: "https://bscscan.com/tx/0xb13b8b8d07fa0e4b8c294b184d4bea4771aec0b28025d9be781d385f85b299d6" },
    ],
  },
  {
    id: "pay-pol",
    section: "payouts",
    tag: "Payout · POL",
    what: "0.15 USDG → 0.1395 USDC",
    sub: "Polygon PoS",
    date: "2026-11-28 05:26",
    chain: "RHC → Polygon",
    block: "#124,802,422",
    links: [
      { k: "RH", label: "0x7c8e…9a99", url: `${RH_TX}0x7c8e7d1659ad551de05b57b19abedb85b8aa367b237dfb0085fc61b0fc379a99` },
      { k: "1Click", label: "0x07bC…79f6", url: `${NI_TX}0x07bCda52e9A1B2C375e554F5ce8378f6564d79f6` },
      { k: "POL", label: "0x1c58…f782", url: "https://polygonscan.com/tx/0x1c58e043f21d7e69a29b0e9342d93b7875166d1aa97b5659e7e13f1d7e7cf782" },
    ],
  },
];

type FilterTab = "all" | "security" | "features" | "payouts";

function LedgerRows({ rows }: { rows: ReceiptRow[] }) {
  return (
    <>
      <div className={r.colHead}>
        <span>Type</span>
        <span>What It Is</span>
        <span>Date (UTC)</span>
        <span>Chain &amp; Block</span>
        <span>Explorer Receipts</span>
      </div>
      {rows.map((row) => (
        <div key={row.id} className={r.row}>
          <span className={`${r.tag} ${row.section === "security" ? r.tagSec : ""}`}>
            <i />
            {row.tag}
          </span>
          <span className={r.what}>
            {row.what}
            <small>· {row.sub}</small>
          </span>
          <span className={r.date}>{row.date}</span>
          <span className={r.chain}>
            {row.chain}
            {row.block && <small>{row.block}</small>}
          </span>
          <span className={r.linksGrid}>
            {row.links.map((lk) => (
              <a key={lk.url} href={lk.url} target="_blank" rel="noreferrer" className={r.txChip}>
                <b>{lk.k}</b>
                <span>{lk.label} ↗</span>
              </a>
            ))}
          </span>
        </div>
      ))}
    </>
  );
}

export default function ReceiptsPage() {
  const [tab, setTab] = useState<FilterTab>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RECEIPTS.filter((item) => {
      if (tab !== "all" && item.section !== tab) return false;
      if (!q) return true;
      return (
        item.what.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.chain.toLowerCase().includes(q) ||
        (item.block ?? "").toLowerCase().includes(q) ||
        item.links.some((l) => l.url.toLowerCase().includes(q) || l.label.toLowerCase().includes(q))
      );
    });
  }, [tab, query]);

  const secRows = filtered.filter((x) => x.section === "security");
  const featRows = filtered.filter((x) => x.section === "features");
  const payRows = filtered.filter((x) => x.section === "payouts");

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1>Receipts</h1>
          <p>Public ledger of every verified security fix, shipped lending feature, and cross-chain payout on Robinhood Chain (4663).</p>
        </div>
        <span>Robinhood Chain · 4663 · NEAR Intents 1Click</span>
      </div>

      {/* Compact 5-Cell KPI Strip */}
      <div className={`${r.summary} bevel`}>
        <div>
          <span>Verified Proofs</span>
          <b className={s.ok}>48 Receipts</b>
          <small>16 indexed milestones</small>
        </div>
        <div>
          <span>HEY Review Fixes</span>
          <b className={s.ok}>M-1 &amp; L-2</b>
          <small>48h Timelock · 90,000s Heartbeat</small>
        </div>
        <div>
          <span>Timelock Owner</span>
          <b>
            <a href={`${RH_ADDR}0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A`} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>
              0x5C0B…493A ↗
            </a>
          </b>
          <small>172,800s minDelay · Sourcify</small>
        </div>
        <div>
          <span>Stock-Backed Loan</span>
          <b className={s.ok}>NVDA / USDG</b>
          <small>Deposit · Borrow · Full Repay</small>
        </div>
        <div>
          <span>Payout Chains</span>
          <b className={s.ok}>5 Networks</b>
          <small>SOL · BASE · ARB · BNB · POL</small>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className={`${r.toolbar} bevel`}>
        <div className={r.tabs}>
          {(
            [
              ["all", "All Sections"],
              ["security", "01 · HEY Review Fixes"],
              ["features", "02 · Shipped Features"],
              ["payouts", "03 · Cross-Chain Payouts"],
            ] as [FilterTab, string][]
          ).map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? r.tabOn : ""} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <label className={r.search}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            placeholder="Filter M-1, NVDA, Solana, Arbitrum, tx…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {/* 01 · HEY REVIEW FIXES */}
      {secRows.length > 0 && (
        <section className={`${r.ledgerBlock} bevel`} id="security">
          <div className={r.blockHead}>
            <span className={r.blockTitle}>
              ● 01 · HEY Review Fixes
              <em>M-1 &amp; L-2 Resolved Onchain</em>
            </span>
            <span className={r.blockMeta}>
              Independent Security Review Remediations
            </span>
          </div>
          <div className={r.ownerBar}>
            <div>
              <span>ChainlinkOracle</span>
              <b>
                <a href={`${RH_ADDR}0xAc892397986B84ff42894739F05fE884D1D4c6da`} target="_blank" rel="noreferrer">
                  0xAc8923…D4c6da ↗
                </a>
              </b>
            </div>
            <div>
              <span>Owner (48h Timelock)</span>
              <b>
                <a href={`${RH_ADDR}0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A`} target="_blank" rel="noreferrer">
                  0x5C0B61…20493A ↗
                </a>
              </b>
            </div>
            <div>
              <span>Enforced Delay &amp; Window</span>
              <b>48h Delay · 90,000s Heartbeat</b>
            </div>
          </div>
          <LedgerRows rows={secRows} />
        </section>
      )}

      {/* 02 · SHIPPED FEATURES */}
      {featRows.length > 0 && (
        <section className={`${r.ledgerBlock} bevel`} id="features">
          <div className={r.blockHead}>
            <span className={r.blockTitle}>
              ● 02 · Shipped Features
              <em>Stock Loan · Supply · Borrow · Repay · 7 Pool Seeds</em>
            </span>
            <span className={r.blockMeta}>
              Robinhood Chain Mainnet (4663)
            </span>
          </div>
          <LedgerRows rows={featRows} />
        </section>
      )}

      {/* 03 · CROSS-CHAIN PAYOUTS PER CHAIN */}
      {payRows.length > 0 && (
        <section className={`${r.ledgerBlock} bevel`} id="payouts">
          <div className={r.blockHead}>
            <span className={r.blockTitle}>
              ● 03 · Cross-Chain Payouts Per Chain
              <em>5 Destination Chains · Status: SUCCESS</em>
            </span>
            <span className={r.blockMeta}>
              Origin TX + NEAR Intents 1Click + Destination Explorer
            </span>
          </div>
          <LedgerRows rows={payRows} />
        </section>
      )}

      {filtered.length === 0 && (
        <div className={r.ledgerBlock} style={{ padding: 24, textAlign: "center" }}>
          <span style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--tx2)" }}>
            No receipts match &ldquo;{query}&rdquo;.
          </span>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 14 }}>
        <span style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--tx3)" }}>
          All 48 links open verified transactions on Blockscout, NEAR Intents Explorer, Solscan, Basescan, Arbiscan, BscScan, and PolygonScan.
        </span>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a href="https://defillama.com/protocol/lengo" target="_blank" rel="noreferrer" className="btn">DefiLlama ↗</a>
          <Link href="/app" className="btn btn-primary">Open Markets →</Link>
          <Link href="/app/routes" className="btn">Cross-Chain Routes →</Link>
        </div>
      </div>
    </>
  );
}
