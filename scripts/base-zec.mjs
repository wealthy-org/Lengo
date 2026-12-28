#!/usr/bin/env node
// cbZEC/USDC market on Base (8453).
//
//   node scripts/base-zec.mjs                          checks + full loan cycle, simulated on a live Base node
//   node scripts/base-zec.mjs --deploy --account NAME  the same checks, then deploys with a Foundry keystore
//
// forge script cannot be used here: cbZEC is a Base-native token (code 0xef) that forge's local EVM
// cannot execute. Signing goes through `cast send`, which estimates on the node and asks for the
// keystore password itself. This script never sees a key or a password.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient, decodeFunctionResult, encodeDeployData, encodeFunctionData, erc20Abi, formatEther, formatUnits,
  getAddress, http, parseAbi,
} from "viem";
import { base } from "viem/chains";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONTRACTS = join(ROOT, "contracts");
const MANIFEST = join(CONTRACTS, "deployments/8453-markets.json");
const RPC = process.env.BASE_RPC || base.rpcUrls.default.http[0];
const HOLDER = "0xE7030bE388b8E247aBe0C9fa876673e83fBcBD3C"; // Aerodrome cbZEC/USDC pool, used only inside eth_call

const args = process.argv.slice(2);
const deploy = args.includes("--deploy");
const account = args[args.indexOf("--account") + 1];
const cfg = JSON.parse(readFileSync(join(CONTRACTS, "deployments/8453-zec.config.json"), "utf8"));
const client = createPublicClient({ chain: base, transport: http(RPC, { retryCount: 5, retryDelay: 600 }) });

const fail = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };
const check = (ok, m) => { if (!ok) fail(m); console.log(`  ✓ ${m}`); };
const artifact = (file, name) => JSON.parse(readFileSync(join(CONTRACTS, `cache/base-zec/out/${file}/${name}.json`), "utf8"));

if (deploy && (!args.includes("--account") || !account || account.startsWith("--"))) fail("--deploy needs --account <keystore name>");

// Without this flag forge rewrites `new X()` under test/ into a cheatcode call that a real node cannot run.
execFileSync("forge", ["build", "src", "test/base", "--silent"], {
  cwd: CONTRACTS, stdio: "inherit",
  env: { ...process.env, FOUNDRY_DYNAMIC_TEST_LINKING: "false", FOUNDRY_OUT: "cache/base-zec/out", FOUNDRY_CACHE_PATH: "cache/base-zec" },
});
const Oracle = artifact("ChainlinkOracle.sol", "ChainlinkOracle");
const Market = artifact("LengoMarket.sol", "LengoMarket");
const Cycle = artifact("ZecCycle.sol", "ZecCycle");

const params = (oracle) => ({
  collateral: cfg.collateral, debtAsset: cfg.debtAsset, oracle,
  maxLtv: BigInt(cfg.maxLtv), liqThreshold: BigInt(cfg.liqThreshold), liqBonus: BigInt(cfg.liqBonus),
  closeFactor: BigInt(cfg.closeFactor), aprWad: BigInt(cfg.aprWad), maxOracleAge: BigInt(cfg.maxAge),
});
const ZERO = "0x0000000000000000000000000000000000000000";
const feedAbi = parseAbi([
  "function description() view returns (string)",
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
]);

console.log(`\nInputs (${RPC})`);
check((await client.getChainId()) === cfg.chainId, `chain ${cfg.chainId}`);
const read = (address, abi, functionName, a = []) => client.readContract({ address, abi, functionName, args: a });
check((await read(cfg.collateral, erc20Abi, "symbol")) === "cbZEC" && (await read(cfg.collateral, erc20Abi, "decimals")) === 8, "collateral is cbZEC, 8 decimals");
check((await read(cfg.debtAsset, erc20Abi, "symbol")) === "USDC" && (await read(cfg.debtAsset, erc20Abi, "decimals")) === 6, "debt asset is USDC, 6 decimals");
check((await read(cfg.feed, feedAbi, "description")) === "ZEC / USD", "feed is Chainlink ZEC / USD");
const round = await read(cfg.feed, feedAbi, "latestRoundData");
const feedDec = await read(cfg.feed, feedAbi, "decimals");
const age = Math.floor(Date.now() / 1000) - Number(round[3]);
check(round[1] > 0n && age < Number(cfg.maxAge), `feed is fresh: $${Number(formatUnits(round[1], feedDec)).toFixed(2)}, ${Math.max(0, age)}s old, ${feedDec} decimals`);

console.log("\nLoan cycle (eth_call, nothing is sent)");
const { data } = await client.call({
  account: HOLDER, to: HOLDER, gas: 25_000_000n,
  data: encodeFunctionData({ abi: Cycle.abi, functionName: "run", args: [params(ZERO), cfg.feed, BigInt(cfg.collateralCap), BigInt(cfg.supplyCap)] }),
  stateOverride: [{ address: HOLDER, code: Cycle.deployedBytecode.object }],
}).catch((e) => fail(`simulation reverted: ${e.shortMessage || e.message}\n${e.walk?.((x) => x.data)?.data ?? e.details ?? ""}`));
const r = decodeFunctionResult({ abi: Cycle.abi, functionName: "run", data });
const price = Number(r.price) / 1e8;
const want = price * (Number(cfg.maxLtv) / 1e18) - 1;
check(Math.abs(price - Number(formatUnits(round[1], feedDec))) / price < 0.05, `oracle normalises 18 -> 8 decimals: $${price.toFixed(2)}`);
check(r.overCapRejected, `deposit above the ${Number(cfg.collateralCap) / 1e8} cbZEC cap is rejected`);
check(r.overLtvRejected, `borrow above ${Number(cfg.maxLtv) / 1e16}% LTV is rejected`);
check(Math.abs(Number(r.borrowed) / 1e6 - want) < 0.01, `1 cbZEC borrows ${(Number(r.borrowed) / 1e6).toFixed(2)} USDC`);
check(r.debtAfterRepay === 0n && r.returnedCollateral === 100_000_000n, "repay all, then all collateral comes back");
check(r.healthyLiquidationRejected, "a healthy position cannot be liquidated");
const seized = (Number(r.liquidatorRepaid) / 1e6) * (1 + Number(cfg.liqBonus) / 1e18) / (price * 0.7);
check(Math.abs(Number(r.liquidatorSeized) / 1e8 - seized) < 1e-6, `after a 30% drop, liquidator repays ${Number(r.liquidatorRepaid) / 1e6} USDC and gets ${Number(r.liquidatorSeized) / 1e8} cbZEC`);
check(r.lenderWithdrew === 100_000_000n, "lender can withdraw idle USDC");

const deployer = getAddress(cfg.deployer);
const eth = await client.getBalance({ address: deployer });
console.log(`\nDeployer ${deployer}: ${formatEther(eth)} ETH on Base`);
if (!deploy) {
  console.log("Simulation passed. Nothing was deployed.");
  process.exit(0);
}

// ---------------------------------------------------------------- deploy
if (JSON.parse(readFileSync(MANIFEST, "utf8")).markets.cbZEC) fail("8453-markets.json already has a cbZEC market");
check(eth > 0n, "deployer has ETH for gas");
const signer = spawnSync("cast", ["wallet", "address", "--account", account], { stdio: ["inherit", "pipe", "inherit"] });
check(signer.status === 0 && signer.stdout.toString().trim().toLowerCase() === deployer.toLowerCase(), `keystore ${account} is the deployer`);

async function send(label, tail) {
  console.log(`\n→ ${label}`);
  const p = spawnSync("cast", ["send", "--rpc-url", RPC, "--account", account, "--json", ...tail], { stdio: ["inherit", "pipe", "inherit"] });
  if (p.status !== 0) fail(`${label} failed. Stop here and check the deployer on basescan.org before retrying.`);
  const { transactionHash } = JSON.parse(p.stdout.toString().trim().split("\n").pop());
  const rc = await client.waitForTransactionReceipt({ hash: transactionHash, confirmations: 3 });
  if (rc.status !== "success") fail(`${label} reverted: ${transactionHash}`);
  console.log(`  ${transactionHash}`);
  return rc;
}
const calldata = (abi, functionName, a) => encodeFunctionData({ abi, functionName, args: a });

const o = await send("Deploy ChainlinkOracle", ["--create", encodeDeployData({ abi: Oracle.abi, bytecode: Oracle.bytecode.object, args: [deployer] })]);
const oracle = getAddress(o.contractAddress);
await send("Set USDC peg", [oracle, calldata(Oracle.abi, "setFixedPeg", [cfg.debtAsset, 100_000_000n])]);
await send("Set ZEC / USD feed", [oracle, calldata(Oracle.abi, "setFeed", [cfg.collateral, cfg.feed, BigInt(cfg.maxAge)])]);
const m = await send("Deploy LengoMarket", ["--create", encodeDeployData({ abi: Market.abi, bytecode: Market.bytecode.object, args: [params(oracle)] })]);
const market = getAddress(m.contractAddress);
await send("Set caps", [market, calldata(Market.abi, "setCaps", [BigInt(cfg.collateralCap), BigInt(cfg.supplyCap)])]);

console.log("\nOnchain result");
check((await read(market, Market.abi, "oracle")).toLowerCase() === oracle.toLowerCase(), "market reads the new oracle");
check((await read(market, Market.abi, "collateralCap")) === BigInt(cfg.collateralCap) && (await read(market, Market.abi, "supplyCap")) === BigInt(cfg.supplyCap), "caps are set");
check((await read(oracle, Oracle.abi, "getPrice", [cfg.collateral]))[0] > 0n, "oracle returns a ZEC price");
writeFileSync(MANIFEST, JSON.stringify({ chainId: 8453, oracle, startBlock: o.blockNumber.toString(), markets: { cbZEC: market } }, null, 2) + "\n");
console.log(`\noracle ${oracle}\nmarket ${market}\nWritten to contracts/deployments/8453-markets.json`);
