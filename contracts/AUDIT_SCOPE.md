# Lengo — Mainnet Smart Contract Audit Scope (Robinhood Chain 4663)

**Protocol:** Lengo (`https://www.lengoapp.tech`)  
**Target Network:** Robinhood Chain Mainnet (`Chain ID: 4663`, Arbitrum Orbit L2)  
**Compiler:** Solidity `0.8.24` (Optimizer `200` runs)  
**Dependencies:** OpenZeppelin Contracts `v5.1.0` (`Ownable2Step`, `SafeERC20`, `ReentrancyGuard`, `TimelockController`)

---

## 1. In-Scope Production Contracts (3 Files · 427 Raw Lines / ~295 nSLOC)

Only the following **3 Solidity files** in `contracts/src/` are deployed and used on Robinhood Chain Mainnet (`4663`):

| File | Raw Lines | Est. nSLOC | Description |
|---|---:|---:|---|
| [`contracts/src/LengoMarket.sol`](src/LengoMarket.sol) | `326` | `~225` | Single-collateral isolated lending market (RAY per-second borrow index, virtual share offset against inflation/donation attacks, keeperless Chainlink staleness guard, non-custodial pause where `repay`, debt-free `withdrawCollateral`, `withdrawSupply`, and `liquidate` never pause). |
| [`contracts/src/ChainlinkOracle.sol`](src/ChainlinkOracle.sol) | `95` | `~65` | Keeperless Chainlink `AggregatorV3Interface` adapter with per-feed heartbeat enforcement (`90,000s` for 24h heartbeat feeds) and canonical `$1.00` fixed peg (`1e8`) for the `USDG` debt asset. Owned by a 48-hour OpenZeppelin `TimelockController`. |
| [`contracts/src/IPriceOracle.sol`](src/IPriceOracle.sol) | `6` | `~5` | Minimal price oracle interface (`getPrice(address) returns (uint256 price, uint256 updatedAt)`). |
| **Total In-Scope** | **427** | **~295** | **3 immutable production files** |

---

## 2. Out-of-Scope Files (Testnet-Only & Standard OpenZeppelin)

The following files in `contracts/src/` are **Testnet (`46630`) mocks only** and are **NOT** part of Mainnet production:
- `contracts/src/DemoOracle.sol` (`26` lines — Testnet 46630 demo oracle)
- `contracts/src/PriceOracle.sol` (`80` lines — Testnet 46630 push oracle)
- `contracts/src/TestToken.sol` (`33` lines — Testnet 46630 faucet ERC-20)
- `@openzeppelin/contracts/governance/TimelockController.sol` (Unmodified OpenZeppelin v5.1.0 `TimelockController` deployed at `0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A`)

---

## 3. Live Mainnet Deployment Addresses (Robinhood Chain `4663`)

All contracts are verified (`exact_match`) on Sourcify and Robinhood Chain Blockscout:

| Contract | Address | Parameters |
|---|---|---|
| `ChainlinkOracle` | [`0xAc892397986B84ff42894739F05fE884D1D4c6da`](https://robinhoodchain.blockscout.com/address/0xAc892397986B84ff42894739F05fE884D1D4c6da) | Owned by 48h `TimelockController` (`0x5C0B…493A`) |
| `TimelockController` (48h) | [`0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A`](https://robinhoodchain.blockscout.com/address/0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A) | `minDelay = 172,800s` (48h) · 2-signer proposers/executors |
| `LengoMarket (WETH / USDG)` | [`0x8f1CDFEa078D84d0a2f974c658f71CF4B54c5900`](https://robinhoodchain.blockscout.com/address/0x8f1CDFEa078D84d0a2f974c658f71CF4B54c5900) | 60% Max LTV · 75% LT · 8.0% APR · Cap 25 WETH / 50k USDG |
| `LengoMarket (cbBTC / USDG)` | [`0x75ae697448233142Ca295262b25B55e65856352E`](https://robinhoodchain.blockscout.com/address/0x75ae697448233142Ca295262b25B55e65856352E) | 65% Max LTV · 78% LT · 7.5% APR · Cap 1 cbBTC / 50k USDG |
| `LengoMarket (WBTC / USDG)` | [`0xC11B5cEd0A906aF856937ea64aBEeEfF04ACfAd3`](https://robinhoodchain.blockscout.com/address/0xC11B5cEd0A906aF856937ea64aBEeEfF04ACfAd3) | 65% Max LTV · 78% LT · 7.5% APR · Cap 1 WBTC / 50k USDG |
| `LengoMarket (USDe / USDG)` | [`0x781435104117c5583c6D175784007Ca171d47f30`](https://robinhoodchain.blockscout.com/address/0x781435104117c5583c6D175784007Ca171d47f30) | 80% Max LTV · 88% LT · 6.5% APR · Cap 50k USDe / 50k USDG |
| `LengoMarket (NVDA / USDG)` | [`0x7D81A78F6a52264E0064764b2b1250385E5e193A`](https://robinhoodchain.blockscout.com/address/0x7D81A78F6a52264E0064764b2b1250385E5e193A) | 50% Max LTV · 65% LT · 9.0% APR · Cap 300 NVDA / 50k USDG |
| `LengoMarket (TSLA / USDG)` | [`0xa4CaCae0e5221d6B5a2B1630f7F6f36e6b9eF99a`](https://robinhoodchain.blockscout.com/address/0xa4CaCae0e5221d6B5a2B1630f7F6f36e6b9eF99a) | 50% Max LTV · 65% LT · 9.0% APR · Cap 150 TSLA / 50k USDG |
| `LengoMarket (AAPL / USDG)` | [`0xDF97819e82A634ff82689c282067b74D574467A3`](https://robinhoodchain.blockscout.com/address/0xDF97819e82A634ff82689c282067b74D574467A3) | 55% Max LTV · 70% LT · 8.5% APR · Cap 150 AAPL / 50k USDG |

---

## 4. Prior Security Review & Completed Onchain Remediations

An independent preliminary review by **HEY Research Lab** reported **0 Critical** and **0 High** findings:
- **M-1 (Resolved Onchain):** `ChainlinkOracle` ownership was transferred via `Ownable2Step` to the 48-hour `TimelockController` (`0x5C0B61b5419edF0b79E35B4A6D8ADbBfab20493A`) at block `125,649,037` ([tx `0x61b98326…57b7`](https://robinhoodchain.blockscout.com/tx/0x61b98326119ff14ef44e12af7ff47571c073f3e1fb55963264e7c103a01857b7)).
- **L-2 (Resolved Onchain):** `WETH` and `USDe` `maxStaleness` in `ChainlinkOracle` were aligned to `90,000s` (25 hours, matching Chainlink's 24h heartbeat) at blocks `125,648,921` & `125,648,954` ([tx `0xc24e9428…b7ee`](https://robinhoodchain.blockscout.com/tx/0xc24e942895d3afa8afe86549a1cf170937080032a9195b0299f73e2cd8f1b7ee) & [tx `0xd5bda680…9d25`](https://robinhoodchain.blockscout.com/tx/0xd5bda680d35dbb2e91978ea75f36f8c5d26a927bea470f272e78005fb73d9d25)). Later, per Kann Audits M-01, `USDe` was set to `7,200s` through the 48h Timelock at block `134,711,702` ([tx `0x2a459cc7…b7f0`](https://robinhoodchain.blockscout.com/tx/0x2a459cc7dbb96fdb13b25781fed67e6442d0145428e81caecbb88c123f99b7f0)).
- **L-1 & Informational Disclosures:** Documented in `/docs#limits` (`https://www.lengoapp.tech/docs#limits`), including the v1.0 dust-collateral bad-debt write-off edge case (`collateral == 0` check when `< ~1.2e7 wei` dust remains) and ERC-8056 stock-token `uiMultiplier()` architecture.

### Kann Audits fix review: v2 market assumptions

These apply to markets deployed from the `kann-fixes` code. The live v1 markets keep the v1 code.

- **Supported tokens (L-04):** Markets credit exactly the amount transferred and revert with `UnsupportedToken` if the received balance differs. That rejects fee-on-transfer tokens. **Rebasing tokens, where raw balances change without a transfer, are not supported and are not listed.** ERC-8056 stock tokens keep stable raw balances: `uiMultiplier()` only scales the displayed amount. Each new asset's raw-balance behavior is checked before listing. Issuer-upgradeable tokens are re-checked after any upgrade.
- **Price unit (L-03):** Every oracle quotes USD per whole token with 8 decimals and exposes `priceDecimals() == 8`. The market checks this at deploy. `ChainlinkOracle` re-checks each feed's decimals on every read and returns no price if they changed.
- **Oracle age (M-01):** `ChainlinkOracle` returns the round's real `updatedAt`. Each market's `maxOracleAge` must cover its feed's heartbeat. The WETH market uses 90,000 s for the 24h ETH/USD heartbeat.
- **Close factor (I-04):** `closeFactor` limits the repayment of a **single** `liquidate` call to that share of the current debt. Repeated calls can liquidate a position fully. The constructor requires:
  - `0 < closeFactor <= 100%`
  - `liqBonus <= 20%`
  - `maxOracleAge > 0`
  - `liqThreshold * (1 + liqBonus) < 1`

  So a partial liquidation near HF = 1 always improves health.
- **Bad-debt timing (I-02, acknowledged, v1 and v2):** A loan keeps its full value in `totalSupplyAssets()` until a liquidation leaves zero collateral. At that point the remaining debt is written off (`BadDebt`) and the loss is shared pro rata by the suppliers still in the pool. Suppliers who withdraw before the write-off exit at full value. This is standard isolated-pool accounting; liquidation is permissionless and the liquidation bonus rewards closing unhealthy positions early.
- **Dust settlement (L-02):** If the remaining collateral is worth less than one unit of the debt asset at fresh prices, `liquidate` seizes it for no repayment. The leftover debt is then written off as `BadDebt`. Fresh prices are required, so a stale feed cannot trigger a write-off.

---

## 5. Running the Foundry Test Suite (`623` Lines of Unit, Edge, Fuzz & Invariant Tests)

```bash
cd contracts
forge test -vvv
```

Test files in `contracts/test/`:
- `LengoMainnet.t.sol` (`243` lines — ChainlinkOracle heartbeat, peg, decimals, and Mainnet market lifecycle tests)
- `LengoMarket.t.sol` (`139` lines — Core supply, borrow, interest accrual, repay, withdraw, and liquidation tests)
- `LengoMarket.edge.t.sol` (`110` lines — Pause guarantees, cap enforcement, stale oracle guards, and rounding boundaries)
- `LengoMarket.invariant.t.sol` (`131` lines — 128,000-call stateful invariant suite verifying collateral segregation and solvency)
