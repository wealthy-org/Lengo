"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import s from "../app/trade.module.css";
import r from "./receipts.module.css";

type ProofLink = {
  tag: string;
  label: string;
  url: string;
};

type ReceiptRow = {
  id: string;
  section: "security" | "features" | "payouts" | "seeds";
  badge: string;
  what: string;
  detail: string;
  date: string;
  chain: string;
  block: string;
  links: ProofLink[];
};

const RH_TX = "https://robinhoodchain.blockscout.com/tx/";
const RH_ADDR = "https://robinhoodchain.blockscout.com/address/";
const NI_TX = "https://explorer.near-intents.org/transactions/";

const RECEIPTS: ReceiptRow[] = [
  // ── 01 · HEY RESEARCH SECURITY REVIEW FIXES (M-1 & L-2) ─────────────────
  {
    id: "m1-exec",
    section: "security",
    badge: "M-1 Resolved",
    what: "Execute 48h Timelock Ownership Handoff (acceptOwnership + updateDelay)",
    detail: "TimelockController (0x5C0B…493A) accepts ChainlinkOracle (0xAc89…c6da) ownership and locks minDelay = 172,800s (48 hours)",
    date: "2026-11-29 09:33 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #125,649,037",
    links: [
      { tag: "Execute TX", label: "0x61b983…57b7", url: `${RH_TX}0x61b98326119ff14ef44e12af7ff47571c073f3e1fb55963264e7c103a01857b7` },
      { tag: "Timelock", label: "0x5C0B61…493A", url: `${RH_ADDR}0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A` },
      { tag: "Oracle", label: "0xAc8923…c6da", url: `${RH_ADDR}0xAc892397986B84ff42894739F05fE884D1D4c6da` },
    ],
  },
  {
    id: "m1-sched",
    section: "security",
    badge: "M-1 Timelock",
    what: "Schedule Atomic Timelock Batch (acceptOwnership + 48h Delay)",
    detail: "Queued Ownable2Step acceptance and 172,800s minimum delay enforcement on TimelockController",
    date: "2026-11-29 09:33 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #125,649,021",
    links: [
      { tag: "Schedule TX", label: "0x010474…ff0a", url: `${RH_TX}0x0104749fe80392016775861c4e216903fbc9c8e9743ade59f84e8b6b5788ff0a` },
    ],
  },
  {
    id: "m1-xfer",
    section: "security",
    badge: "M-1 Ownable2Step",
    what: "Initiate ChainlinkOracle.transferOwnership(TimelockController)",
    detail: "Nominated OpenZeppelin TimelockController (0x5C0B…493A) as pendingOwner of ChainlinkOracle",
    date: "2026-11-29 09:33 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #125,649,006",
    links: [
      { tag: "Transfer TX", label: "0x3bb606…370f", url: `${RH_TX}0x3bb606b1baf533c0ebc07b0f2c9e60a66e0d7b0dac475211258d8c1cd1ed370f` },
    ],
  },
  {
    id: "m1-deploy",
    section: "security",
    badge: "M-1 Contract",
    what: "Deploy OpenZeppelin TimelockController (2-Signer Proposers/Executors)",
    detail: "Sourcify-verified TimelockController deployed at 0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A",
    date: "2026-11-29 09:33 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #125,648,992",
    links: [
      { tag: "Deploy TX", label: "0xde7fdd…3a08", url: `${RH_TX}0xde7fdd5074463cc5f96ab7dba34ff671b8b962a6e35a7e9cbc44f3e8e4c83a08` },
      { tag: "Contract", label: "0x5C0B61…493A", url: `${RH_ADDR}0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A` },
    ],
  },
  {
    id: "l2-weth",
    section: "security",
    badge: "L-2 Resolved",
    what: "Align WETH Feed maxStaleness to 90,000s (25h) on ChainlinkOracle",
    detail: "ChainlinkOracle.setFeed(WETH, ETH_USD_FEED, 90000) matching Chainlink 24h heartbeat + 1h buffer",
    date: "2026-11-29 09:33 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #125,648,921",
    links: [
      { tag: "setFeed TX", label: "0xc24e94…b7ee", url: `${RH_TX}0xc24e942895d3afa8afe86549a1cf170937080032a9195b0299f73e2cd8f1b7ee` },
    ],
  },
  {
    id: "l2-usde",
    section: "security",
    badge: "L-2 Resolved",
    what: "Align USDe Feed maxStaleness to 90,000s (25h) on ChainlinkOracle",
    detail: "ChainlinkOracle.setFeed(USDe, USDE_USD_FEED, 90000) matching Chainlink 24h stablecoin heartbeat",
    date: "2026-11-29 09:33 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #125,648,954",
    links: [
      { tag: "setFeed TX", label: "0xd5bda6…9d25", url: `${RH_TX}0xd5bda680d35dbb2e91978ea75f36f8c5d26a927bea470f272e78005fb73d9d25` },
    ],
  },

  // ── 02 · SHIPPED PROTOCOL FEATURES ──────────────────────────────────────
  {
    id: "rwa-borrow",
    section: "features",
    badge: "Stock-Backed Loan",
    what: "First Stock-Backed Loan — Borrow 0.20 USDG against NVDA Collateral",
    detail: "LengoMarket(NVDA/USDG 0x7D81…193A).borrow(200000) executed live during US Market Open session",
    date: "2026-11-30 17:53 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #126,708,484",
    links: [
      { tag: "Borrow TX", label: "0x25e833…18f3", url: `${RH_TX}0x25e833ef9a3f0023e482083921945fce3574341ec44670a5e3f9b1e07eed18f3` },
      { tag: "NVDA Market", label: "0x7D81A7…193A", url: `${RH_ADDR}0x7D81A78F6a52264E0064764b2b1250385E5e193A` },
    ],
  },
  {
    id: "rwa-deposit",
    section: "features",
    badge: "Stock Collateral",
    what: "Lock Tokenized Stock Collateral — Deposit 0.003620 NVDA",
    detail: "Approved NVDA (0xd060…9EEC) and executed LengoMarket(NVDA/USDG).depositCollateral(0.003620 NVDA)",
    date: "2026-11-30 17:52 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #126,708,126",
    links: [
      { tag: "Deposit TX", label: "0x894bd6…8650", url: `${RH_TX}0x894bd618a70c268ee8c81040eb93e75c6a933dec3ce19e366cc0a0df22868650` },
      { tag: "Approve TX", label: "0x7eeb13…ff63", url: `${RH_TX}0x7eeb1372f2bb5468dd52b5b01717b32cacd7dfe81ef5d23afb799986622eff63` },
    ],
  },
  {
    id: "rwa-repay",
    section: "features",
    badge: "Stock Repay & Exit",
    what: "Full Stock Loan Settlement (0.200001 USDG → 0 Debt) & NVDA Exit",
    detail: "Zero-dust RAY interest settlement via repay(max) and full NVDA collateral withdrawal",
    date: "2026-11-30 17:54 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #126,708,765",
    links: [
      { tag: "Repay TX", label: "0xe71b74…f818", url: `${RH_TX}0xe71b7451aa3cee684137e96355a17f568e96cce24014c05d120ba0c18ae3f818` },
      { tag: "Exit NVDA", label: "0x83f93f…f1c8", url: `${RH_TX}0x83f93fd656158f49c499e8c879599905454609079c8de7bd72e31ef0d305f1c8` },
    ],
  },
  {
    id: "pool-supply-2",
    section: "features",
    badge: "Community Supply",
    what: "Cross-Chain Community Pool Supply #2 — 0.129573 USDG → WETH/USDG",
    detail: "Second independent lender (0xb91E…B5AE) supplying routed USDG via /app/routes Step 2",
    date: "2026-11-28 14:57 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #125,097,052",
    links: [
      { tag: "Supply TX", label: "0x970c96…a046", url: `${RH_TX}0x970c967609fa3983467ebd3e781126dee2dadfa380151f266d219227a931a046` },
      { tag: "Approve TX", label: "0x047233…0112", url: `${RH_TX}0x04723328d50ba9902b87d03833a14a31bb29f8758d18c302c237ae5e16990112` },
    ],
  },
  {
    id: "pool-supply-1",
    section: "features",
    badge: "Community Supply",
    what: "Cross-Chain Community Pool Supply #1 — 0.245251 USDG → WETH/USDG",
    detail: "Supplied routed USDG directly from /app/routes Cross-chain supply flow into WETH/USDG pool",
    date: "2026-11-28 05:31 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #124,805,845",
    links: [
      { tag: "Supply TX", label: "0xcf2e76…5c85", url: `${RH_TX}0xcf2e76b91b2d4cc024616ce3accaecba8743ccc4ef022aff40c9639ec4e25c85` },
      { tag: "Approve TX", label: "0x1efaa7…4655", url: `${RH_TX}0x1efaa7f0b285ac27db530f865910295cc5f0f123da833f37f2f1996359f74655` },
    ],
  },
  {
    id: "xchain-repay",
    section: "features",
    badge: "Cross-Chain Repay",
    what: "Full Cross-Chain Debt Repay & WETH Collateral Exit (SOL → USDG → Exit)",
    detail: "SOL routed via 1Click into USDG on RHC, zero-dust full debt repay (0.005003 USDG), and 0.0010 WETH unlocked",
    date: "2026-11-26 08:24 UTC",
    chain: "Solana → RHC (4663)",
    block: "Blocks #123,537,392 – #123,542,369",
    links: [
      { tag: "1Click Intent", label: "Tzb8ET…jFN9", url: `${NI_TX}Tzb8ET9kjsEBR95A4qC35FXzJsWpuaCgE9wKaoajFN9` },
      { tag: "Repay TX", label: "0x88a0e4…44c8", url: `${RH_TX}0x88a0e4bfdfa2b444d205b3f8b125afab714346d86a864451e5a36aa8e55844c8` },
      { tag: "Withdraw WETH", label: "0x563d35…b41f", url: `${RH_TX}0x563d35bd6f8dbb8e56c1029e04dda04f164b2ba1bdd893e216d22195b6aab41f` },
    ],
  },
  {
    id: "m1-loan-cycle",
    section: "features",
    badge: "Core Loan Cycle",
    what: "First Mainnet WETH/USDG Lifecycle (Deposit → Borrow → Repay → Withdraw)",
    detail: "Independent borrower (0xb91E…B5AE): 0.0001 WETH locked, 0.005 USDG borrowed, full repay, and collateral exit",
    date: "2026-11-25 02:24 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Blocks #122,704,649 – #122,705,887",
    links: [
      { tag: "Deposit", label: "0x4ff7f8…6b98", url: `${RH_TX}0x4ff7f8d8c6c72ede29a11b76ffddca948c662f57d4eb220a8e34654fde9d6b98` },
      { tag: "Borrow", label: "0x57356f…5f4d", url: `${RH_TX}0x57356f96ef1e9bebc9345de9530628c919faf2f9348c082f83b62cb240435f4d` },
      { tag: "Repay", label: "0xabdb08…5bcb", url: `${RH_TX}0xabdb082cf3c0fd5fd1875f616b0b4fa3b71bd7f3ac811157edffd4ad32725bcb` },
      { tag: "Exit", label: "0x112339…a2f7", url: `${RH_TX}0x1123391fe9d0a87e5c2146b2cb577573b022bc48dbc31f1f37ff625e0416a2f7` },
    ],
  },
  {
    id: "inflow-weth",
    section: "features",
    badge: "Collateral Inflow",
    what: "Inbound 1Click Route (SOL → RHC ETH) & Initial 0.0010 WETH Collateral Lock",
    detail: "External SOL routed via NEAR Intents 1Click to Robinhood Chain and locked in LengoMarket (WETH/USDG)",
    date: "2026-11-24 16:39 UTC",
    chain: "Solana → RHC (4663)",
    block: "Block #122,371,051",
    links: [
      { tag: "1Click Inflow", label: "8odbSG…xvUpT", url: `${NI_TX}8odbSG4R97vEiRf1kS6TkiGUw6SzEqBKzEAdoxqxvUpT` },
      { tag: "Deposit WETH", label: "0x3fe623…7244", url: `${RH_TX}0x3fe623a150a3b1a6462a4c2d5ff8a7508fad4584ccfeabbbcc091ab3e6a77244` },
    ],
  },

  // ── 03 · CROSS-CHAIN PAYOUTS PER CHAIN (NEAR INTENTS 1CLICK) ────────────
  {
    id: "payout-sol",
    section: "payouts",
    badge: "Solana Payout",
    what: "Robinhood Chain USDG → Solana Mainnet USDC (1.00 USDG → 0.806257 USDC)",
    detail: "Settled in ~42s to Solana wallet HZXty2…BKiY via NEAR Intents 1Click (Status: SUCCESS)",
    date: "2026-11-26 05:34 UTC",
    chain: "RHC (4663) → Solana",
    block: "RH Block #123,473,713",
    links: [
      { tag: "RH Origin TX", label: "0xc6684d…9644", url: `${RH_TX}0xc6684d3643a3d0378129c7b2ed80de1f44851e8ae71d4dcbb520b52016d09644` },
      { tag: "1Click", label: "0x0D650E…6283", url: `${NI_TX}0x0D650Ee3D0961B376a9b90fB12e5fE0BD9D46283` },
      { tag: "Solana TX", label: "PWUk1x…7RUwV", url: "https://solscan.io/tx/PWUk1xC3DdzyGvPZu9rVviDkj1EpNapzftXxjWPWwpfdFf6PyRMAWkmZqWbp8oCgk4jhuJFDgqz8pRzZV77RUwV" },
    ],
  },
  {
    id: "payout-base",
    section: "payouts",
    badge: "Base Payout",
    what: "Robinhood Chain USDG → Base Mainnet USDC (0.30 USDG → 0.296513 USDC)",
    detail: "Settled via NEAR Intents 1Click to Base recipient 0xb91E…B5AE (Status: SUCCESS)",
    date: "2026-11-26 08:12 UTC",
    chain: "RHC (4663) → Base",
    block: "RH Block #123,532,715",
    links: [
      { tag: "RH Origin TX", label: "0xa484f3…a7f0", url: `${RH_TX}0xa484f312f7419d09f0d64fd85bcaff29394ed072d53603c510f2d523cf77a7f0` },
      { tag: "1Click", label: "0x0cC24E…2E3d", url: `${NI_TX}0x0cC24E339540688717D23c86fE2783e3DD7C2E3d` },
      { tag: "Base TX", label: "0x7e4f2e…cd0d", url: "https://basescan.org/tx/0x7e4f2eb4a67b2e083993793c4154ce34a23781d6f03e1b866b5e3e78b4c2cd0d" },
    ],
  },
  {
    id: "payout-arb",
    section: "payouts",
    badge: "Arbitrum Payout",
    what: "Robinhood Chain USDG → Arbitrum One USDC (0.15 USDG → 0.144300 USDC)",
    detail: "Settled via NEAR Intents 1Click to Arbitrum recipient 0xb91E…B5AE (Status: SUCCESS)",
    date: "2026-11-28 05:25 UTC",
    chain: "RHC (4663) → Arbitrum",
    block: "RH Block #124,802,355",
    links: [
      { tag: "RH Origin TX", label: "0x832a5e…ade9", url: `${RH_TX}0x832a5e0007347a459b47a1ab56a3dfdb0f9712d09a5802a4d7ef2d1c4118ade9` },
      { tag: "1Click", label: "0xD1c6F7…f669", url: `${NI_TX}0xD1c6F77F9c2E22A9B3Cf77972d7B2d20e926f669` },
      { tag: "Arbitrum TX", label: "0xab6277…5ba9", url: "https://arbiscan.io/tx/0xab62778d215835734109129fde86f2dc9f0e2ce43259cddd27f320ab175a5ba9" },
    ],
  },
  {
    id: "payout-bnb",
    section: "payouts",
    badge: "BNB Chain Payout",
    what: "Robinhood Chain USDG → BNB Chain USDT (0.15 USDG → 0.139640 USDT)",
    detail: "Settled via NEAR Intents 1Click to BNB Smart Chain recipient 0xb91E…B5AE (Status: SUCCESS)",
    date: "2026-11-28 05:25 UTC",
    chain: "RHC (4663) → BNB Chain",
    block: "RH Block #124,802,385",
    links: [
      { tag: "RH Origin TX", label: "0x879485…01fd", url: `${RH_TX}0x879485a80206d2a005e312d9bfb1ff3257ad40261548f7b146abf0d06abb01fd` },
      { tag: "1Click", label: "0x581D10…02c5", url: `${NI_TX}0x581D10cae02143f5051259C350BC55b8083302c5` },
      { tag: "BNB TX", label: "0xb13b8b…99d6", url: "https://bscscan.com/tx/0xb13b8b8d07fa0e4b8c294b184d4bea4771aec0b28025d9be781d385f85b299d6" },
    ],
  },
  {
    id: "payout-pol",
    section: "payouts",
    badge: "Polygon Payout",
    what: "Robinhood Chain USDG → Polygon Mainnet USDC (0.15 USDG → 0.139480 USDC)",
    detail: "Settled via NEAR Intents 1Click to Polygon PoS recipient 0xb91E…B5AE (Status: SUCCESS)",
    date: "2026-11-28 05:26 UTC",
    chain: "RHC (4663) → Polygon",
    block: "RH Block #124,802,422",
    links: [
      { tag: "RH Origin TX", label: "0x7c8e7d…9a99", url: `${RH_TX}0x7c8e7d1659ad551de05b57b19abedb85b8aa367b237dfb0085fc61b0fc379a99` },
      { tag: "1Click", label: "0x07bCda…79f6", url: `${NI_TX}0x07bCda52e9A1B2C375e554F5ce8378f6564d79f6` },
      { tag: "Polygon TX", label: "0x1c58e0…f782", url: "https://polygonscan.com/tx/0x1c58e043f21d7e69a29b0e9342d93b7875166d1aa97b5659e7e13f1d7e7cf782" },
    ],
  },

  // ── 04 · ALL 7 ISOLATED LENDING POOL SEEDS ──────────────────────────────
  {
    id: "seed-weth",
    section: "seeds",
    badge: "Pool Seed · WETH",
    what: "Seed WETH / USDG Isolated Market (2.00 + 2.00 USDG Base Liquidity)",
    detail: "LengoMarket (0x8f1C…5900) initial pool liquidity + lender top-up",
    date: "2026-11-25 02:05 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Blocks #122,693,997 & #123,423,315",
    links: [
      { tag: "Seed #1", label: "0x04887e…f0d7", url: `${RH_TX}0x04887e2dd03391090f3f90eb170bba562955d76122e24bdafb2fbf73f715f0d7` },
      { tag: "Seed #2", label: "0xc18366…115d", url: `${RH_TX}0xc183664bdcbcf7ea5eb6b638407e79f3285e210f34f9f5927c5ccf69571c115d` },
    ],
  },
  {
    id: "seed-nvda",
    section: "seeds",
    badge: "Pool Seed · NVDA",
    what: "Seed NVDA / USDG Isolated RWA Equity Market (0.01 + 0.45 USDG)",
    detail: "LengoMarket (0x7D81…193A) initial seed and active borrow liquidity top-up",
    date: "2026-11-26 08:00 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Blocks #123,528,008 & #126,700,559",
    links: [
      { tag: "Seed #1", label: "0xef3a51…8cfe", url: `${RH_TX}0xef3a519afa18f8c11b68ff13348a11bbbffe3dd2255f83cdaa96d6befed58cfe` },
      { tag: "Top-Up", label: "0x7b06c1…89f6", url: `${RH_TX}0x7b06c10988cac806a4ef2834f8fcd5dba28f67cfd61796f93b006ab6f3ab89f6` },
    ],
  },
  {
    id: "seed-tsla",
    section: "seeds",
    badge: "Pool Seed · TSLA",
    what: "Seed TSLA / USDG Isolated RWA Equity Market (0.01 USDG)",
    detail: "LengoMarket (0xa4Ca…F99a) initial USDG share initialization onchain",
    date: "2026-11-26 08:02 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #123,528,282",
    links: [
      { tag: "Seed TX", label: "0x3ba93b…352b", url: `${RH_TX}0x3ba93b6139f3be8c253c9b3a678bfaa2f084dbbb617bfa01980aeec24f24352b` },
    ],
  },
  {
    id: "seed-aapl",
    section: "seeds",
    badge: "Pool Seed · AAPL",
    what: "Seed AAPL / USDG Isolated RWA Equity Market (0.01 USDG)",
    detail: "LengoMarket (0xDF97…67A3) initial USDG share initialization onchain",
    date: "2026-11-26 08:03 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #123,528,546",
    links: [
      { tag: "Seed TX", label: "0xefce4d…5ec7", url: `${RH_TX}0xefce4d41320bf3d7175043d6dbfbe0720c7f18390bd3b36db2b08922bed05ec7` },
      { tag: "Approve", label: "0x75d876…8fa3", url: `${RH_TX}0x75d8767c5968f05b5893d96cd5ab5ae78f1938f11a0cadc2332eb6525cc58fa3` },
    ],
  },
  {
    id: "seed-cbbtc",
    section: "seeds",
    badge: "Pool Seed · cbBTC",
    what: "Seed cbBTC / USDG Isolated Crypto Market (0.01 USDG)",
    detail: "LengoMarket (0x75ae…352E) initial USDG share initialization onchain",
    date: "2026-11-27 06:53 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #124,065,539",
    links: [
      { tag: "Seed TX", label: "0xdb8084…e0fa", url: `${RH_TX}0xdb808435bd3f9dac585e9658ba6c0cc331902b9e515f29a605e574de9853e0fa` },
      { tag: "Approve", label: "0x4fc4e1…e3da", url: `${RH_TX}0x4fc4e106aa658c624941abca80c50f20bfdc1b854efb4c88035bb2e4ccbce3da` },
    ],
  },
  {
    id: "seed-wbtc",
    section: "seeds",
    badge: "Pool Seed · WBTC",
    what: "Seed WBTC / USDG Isolated Crypto Market (0.01 USDG)",
    detail: "LengoMarket (0xC11B…fAd3) initial USDG share initialization onchain",
    date: "2026-11-27 06:54 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #124,065,612",
    links: [
      { tag: "Seed TX", label: "0x5d55c1…b81f", url: `${RH_TX}0x5d55c1ad35e0986b3e7db7b0e648f037823b0eac714faa3376af039f7cc1b81f` },
      { tag: "Approve", label: "0x30c765…c29c", url: `${RH_TX}0x30c765234f889da650efdec16f26d06bb07fc371a642b4324d13105a47a4c29c` },
    ],
  },
  {
    id: "seed-usde",
    section: "seeds",
    badge: "Pool Seed · USDe",
    what: "Seed USDe / USDG Isolated Stable Market (0.01 USDG)",
    detail: "LengoMarket (0x7814…7f30) initial USDG share initialization onchain",
    date: "2026-11-27 06:54 UTC",
    chain: "Robinhood Chain (4663)",
    block: "Block #124,065,694",
    links: [
      { tag: "Seed TX", label: "0xb035a9…8b63", url: `${RH_TX}0xb035a9c29b5ac2906007f2a05cf6822d3845de29e92e145d78d5f2db15748b63` },
      { tag: "Approve", label: "0xf3c641…1722", url: `${RH_TX}0xf3c641bbd6a0e3a9c48431d2d76055e29d3ed90327829422584a3879c4581722` },
    ],
  },
];

const PAYOUT_CHAIN_SUMMARY = [
  {
    chain: "Solana",
    pair: "1.00 USDG → 0.8063 USDC",
    date: "2026-11-26 05:34 UTC",
    destUrl: "https://solscan.io/tx/PWUk1xC3DdzyGvPZu9rVviDkj1EpNapzftXxjWPWwpfdFf6PyRMAWkmZqWbp8oCgk4jhuJFDgqz8pRzZV77RUwV",
    destLabel: "Solscan ↗",
  },
  {
    chain: "Base",
    pair: "0.30 USDG → 0.2965 USDC",
    date: "2026-11-26 08:12 UTC",
    destUrl: "https://basescan.org/tx/0x7e4f2eb4a67b2e083993793c4154ce34a23781d6f03e1b866b5e3e78b4c2cd0d",
    destLabel: "Basescan ↗",
  },
  {
    chain: "Arbitrum",
    pair: "0.15 USDG → 0.1443 USDC",
    date: "2026-11-28 05:25 UTC",
    destUrl: "https://arbiscan.io/tx/0xab62778d215835734109129fde86f2dc9f0e2ce43259cddd27f320ab175a5ba9",
    destLabel: "Arbiscan ↗",
  },
  {
    chain: "BNB Chain",
    pair: "0.15 USDG → 0.1396 USDT",
    date: "2026-11-28 05:25 UTC",
    destUrl: "https://bscscan.com/tx/0xb13b8b8d07fa0e4b8c294b184d4bea4771aec0b28025d9be781d385f85b299d6",
    destLabel: "BscScan ↗",
  },
  {
    chain: "Polygon",
    pair: "0.15 USDG → 0.1395 USDC",
    date: "2026-11-28 05:26 UTC",
    destUrl: "https://polygonscan.com/tx/0x1c58e043f21d7e69a29b0e9342d93b7875166d1aa97b5659e7e13f1d7e7cf782",
    destLabel: "PolygonScan ↗",
  },
];

type FilterTab = "all" | "security" | "features" | "payouts" | "seeds";

function ReceiptTable({ rows }: { rows: ReceiptRow[] }) {
  return (
    <div className={r.tableWrap}>
      <table className={r.table}>
        <thead>
          <tr>
            <th>Category</th>
            <th>What It Is</th>
            <th>Date (UTC)</th>
            <th>Chain &amp; Block</th>
            <th>Explorer Receipts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <span
                  className={`${r.kindBadge} ${
                    row.section === "security"
                      ? r.kindSec
                      : row.section === "payouts"
                        ? r.kindPayout
                        : ""
                  }`}
                >
                  <i />
                  {row.badge}
                </span>
              </td>
              <td>
                <span className={r.whatTitle}>{row.what}</span>
                <span className={r.whatSub}>{row.detail}</span>
              </td>
              <td className={r.dateCell}>{row.date}</td>
              <td className={r.chainCell}>
                <span className={r.chainName}>{row.chain}</span>
                <span className={r.blockNum}>{row.block}</span>
              </td>
              <td>
                <div className={r.linksWrap}>
                  {row.links.map((lk) => (
                    <a
                      key={lk.url}
                      href={lk.url}
                      target="_blank"
                      rel="noreferrer"
                      className={r.txChip}
                    >
                      <b>{lk.tag}</b>
                      <span>{lk.label} ↗</span>
                    </a>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
        item.detail.toLowerCase().includes(q) ||
        item.badge.toLowerCase().includes(q) ||
        item.chain.toLowerCase().includes(q) ||
        item.block.toLowerCase().includes(q) ||
        item.links.some((l) => l.url.toLowerCase().includes(q) || l.label.toLowerCase().includes(q))
      );
    });
  }, [tab, query]);

  const secRows = filtered.filter((x) => x.section === "security");
  const featRows = filtered.filter((x) => x.section === "features");
  const payRows = filtered.filter((x) => x.section === "payouts");
  const seedRows = filtered.filter((x) => x.section === "seeds");

  const totalTxLinks = useMemo(
    () => RECEIPTS.reduce((acc, row) => acc + row.links.filter((l) => l.url.includes("/tx/") || l.url.includes("/transactions/")).length, 0),
    []
  );

  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1>Onchain Receipts</h1>
          <p>
            Canonical public ledger of every security remediation, shipped lending feature, stock-backed loan, and multi-chain payout executed onchain.
          </p>
        </div>
        <span>Robinhood Chain · 4663 · NEAR Intents 1Click</span>
      </div>

      {/* Top KPI Summary Strip */}
      <div className={`${r.summary} bevel`}>
        <div>
          <span>Verified Receipts</span>
          <b className={s.ok}>{totalTxLinks} Txs</b>
          <small>{RECEIPTS.length} indexed milestones</small>
        </div>
        <div>
          <span>HEY Review Fixes</span>
          <b className={s.ok}>M-1 &amp; L-2</b>
          <small>48h Timelock + 90,000s Heartbeat</small>
        </div>
        <div>
          <span>Stock-Backed Loan</span>
          <b className={s.ok}>NVDA / USDG</b>
          <small>Deposit · Borrow · Full Repay</small>
        </div>
        <div>
          <span>Payout Chains Proven</span>
          <b className={s.ok}>5 Chains</b>
          <small>Solana · Base · Arb · BNB · Pol</small>
        </div>
        <div>
          <span>Isolated Pools Seeded</span>
          <b>7 / 7 Live</b>
          <small>4 Crypto + 3 RWA Stock pools</small>
        </div>
        <div>
          <span>Oracle Timelock Owner</span>
          <b>0x5C0B…493A</b>
          <small>172,800s (48h) minDelay</small>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className={`${r.toolbar} bevel`}>
        <div className={r.tabs}>
          {(
            [
              ["all", `All Proofs (${RECEIPTS.length})`],
              ["security", "HEY Review Fixes (M-1 & L-2)"],
              ["features", "Shipped Features"],
              ["payouts", "Cross-Chain Payouts (5 Chains)"],
              ["seeds", "Pool Seeds (7 Markets)"],
            ] as [FilterTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? r.tabOn : ""}
              onClick={() => setTab(id)}
            >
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
            placeholder="Search M-1, NVDA, Solana, Arbitrum, block, hash…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {/* SECTION 01: HEY RESEARCH SECURITY REVIEW FIXES */}
      {secRows.length > 0 && (
        <section className={r.section} id="security">
          <div className={r.secHead}>
            <h2>01 · HEY Research Security Review Fixes (M-1 &amp; L-2)</h2>
            <span>Independent Review Remediations · Resolved Onchain</span>
          </div>
          <div className={r.govStrip}>
            <div>
              <span>ChainlinkOracle Adapter</span>
              <b>
                <a href={`${RH_ADDR}0xAc892397986B84ff42894739F05fE884D1D4c6da`} target="_blank" rel="noreferrer">
                  0xAc892397986B84ff42894739F05fE884D1D4c6da ↗
                </a>
              </b>
              <small>Ownable2Step · 7 Chainlink feeds + $1.00 USDG peg</small>
            </div>
            <div>
              <span>Current Owner (M-1 · 48h TimelockController)</span>
              <b>
                <a href={`${RH_ADDR}0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A`} target="_blank" rel="noreferrer">
                  0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A ↗
                </a>
              </b>
              <small>minDelay = 172,800s (48 hours) · Sourcify exact_match</small>
            </div>
            <div>
              <span>Heartbeat Alignment (L-2 · WETH &amp; USDe)</span>
              <b>90,000 Seconds (25 Hours)</b>
              <small>Aligned onchain with Chainlink 24h feed heartbeat</small>
            </div>
          </div>
          <ReceiptTable rows={secRows} />
        </section>
      )}

      {/* SECTION 02: SHIPPED PROTOCOL FEATURES */}
      {featRows.length > 0 && (
        <section className={r.section} id="features">
          <div className={r.secHead}>
            <h2>02 · Shipped Features (Stock-Backed Loan, Supply, Borrow &amp; Cross-Chain Repay)</h2>
            <span>Live Protocol Lifecycles · Robinhood Chain 4663</span>
          </div>
          <ReceiptTable rows={featRows} />
        </section>
      )}

      {/* SECTION 03: CROSS-CHAIN PAYOUTS PER CHAIN */}
      {payRows.length > 0 && (
        <section className={r.section} id="payouts">
          <div className={r.secHead}>
            <h2>03 · Cross-Chain Payouts Per Chain (NEAR Intents 1Click)</h2>
            <span>5 Destination Networks Settled · Status: SUCCESS</span>
          </div>
          <div className={r.payoutGrid}>
            {PAYOUT_CHAIN_SUMMARY.map((c) => (
              <div key={c.chain} className={r.payoutCard}>
                <div className={r.payoutHead}>
                  <b>{c.chain}</b>
                  <em>SUCCESS</em>
                </div>
                <div className={r.payoutAmt}>{c.pair}</div>
                <div className={r.payoutDate}>{c.date}</div>
                <a href={c.destUrl} target="_blank" rel="noreferrer" className={r.txChip} style={{ alignSelf: "flex-start", marginTop: 2 }}>
                  <span>{c.destLabel}</span>
                </a>
              </div>
            ))}
          </div>
          <ReceiptTable rows={payRows} />
        </section>
      )}

      {/* SECTION 04: ISOLATED MARKET SEEDS */}
      {seedRows.length > 0 && (
        <section className={r.section} id="seeds">
          <div className={r.secHead}>
            <h2>04 · All 7 Isolated Lending Market Seeds (Crypto &amp; RWA Equities)</h2>
            <span>4 Crypto Markets + 3 RWA Stock Markets · 100% Seeded</span>
          </div>
          <ReceiptTable rows={seedRows} />
        </section>
      )}

      {filtered.length === 0 && (
        <div className={r.tableWrap} style={{ padding: 28, textAlign: "center" }}>
          <p style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--tx2)" }}>
            No receipts match &ldquo;{query}&rdquo; in this category.
          </p>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 18 }}>
        <span style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--tx3)" }}>
          Every link resolves directly to Robinhood Chain Blockscout, NEAR Intents Explorer, Solscan, Basescan, Arbiscan, BscScan, or PolygonScan.
        </span>
        <div style={{ display: "flex", gap: 10 }}>
          <Link href="/app" className="btn btn-primary">Open Lending Markets →</Link>
          <Link href="/app/routes" className="btn">Cross-Chain Routes →</Link>
        </div>
      </div>
    </>
  );
}
