# cbZEC/USDC on Base · deployment and first loan · 28 Dec 2026

Base mainnet (8453) · wallet `0x9178B573219C55586BbAf51Ecb24ACfb27BB7681` (deployer, lender and borrower in this test)

| Contract | Address |
|---|---|
| LengoMarket cbZEC/USDC | [`0xd77aDb708B55A83925E423F064A7f33092d46f2D`](https://basescan.org/address/0xd77aDb708B55A83925E423F064A7f33092d46f2D) |
| ChainlinkOracle | [`0x8Fc5E1dFaeB1a4311CbBF8A387F3db530B78F3e0`](https://basescan.org/address/0x8Fc5E1dFaeB1a4311CbBF8A387F3db530B78F3e0) |
| cbZEC (8 decimals) | [`0xB2000000000000000000008501b13360000cb2EC`](https://basescan.org/address/0xB2000000000000000000008501b13360000cb2EC) |
| USDC (6 decimals) | [`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`](https://basescan.org/address/0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913) |
| Chainlink ZEC / USD (18 decimals) | [`0x69e5BC4988a9AF30Ec827C5609c0D41028446ec0`](https://basescan.org/address/0x69e5BC4988a9AF30Ec827C5609c0D41028446ec0) |

Fixed at deployment: max LTV 45%, liquidation threshold 60%, liquidation bonus 5%, close factor 50%, borrow APR 9%, max oracle age 90,000 s.
Adjustable by the guardian: collateral cap 10 cbZEC, supply cap 5,000 USDC.

## Deployment

| Step | Tx | Block | Time (UTC) |
|---|---|---|---|
| Deploy ChainlinkOracle | [0x2f6c…1e07](https://basescan.org/tx/0x2f6c947dcc32f49c17f414c1791cbb7ccc53c15c30b9299bffdee1be52681e07) | 76395081 | 14:49:51 |
| Set USDC peg at $1.00 | [0x534e…244c](https://basescan.org/tx/0x534e6178c88304dd48782082f37589c3b6681d848272df11ea85d544200c244c) | 76395121 | 14:49:59 |
| Set Chainlink ZEC / USD feed | [0xc488…72ae](https://basescan.org/tx/0xc48869752e354a37a81f85750bd5bede6479f26d84d9e61a168bcb056d9c72ae) | 76395162 | 14:50:08 |
| Deploy LengoMarket | [0xf40d…78a6](https://basescan.org/tx/0xf40d9447e7e5afe0e026a4fdb37228daab7c09cffff22074bc3b790ec69078a6) | 76395241 | 14:50:23 |
| Set caps (10 cbZEC / 5,000 USDC) | [0xd7bb…6db9](https://basescan.org/tx/0xd7bb8ee89c19033967b8cc231b29f537117672d9a37f567338e83d3862b96db9) | 76395286 | 14:50:32 |

## First loan, through the Lengo app

| Step | Tx | Block | Time (UTC) |
|---|---|---|---|
| Supply 1 USDC | [0xfa5d…e41b](https://basescan.org/tx/0xfa5d71bf8ef8cd00a79140a69bb0936aad13034be31e84b8f24513fb33b1e41b) | 76398021 | 14:59:39 |
| Approve 0.002 cbZEC | [0xe24f…844c](https://basescan.org/tx/0xe24f1411885a0ded31f1aa7ad02f278240ca2dd64653b5f35da534721f33844c) | 76399092 | 15:03:14 |
| Deposit 0.002 cbZEC | [0xf8de…1348](https://basescan.org/tx/0xf8de148f7e6143ce023b37cdc3d3970bfd9e949c2ca8f3d3aacf3434bf511348) | 76399136 | 15:03:22 |
| Borrow 0.6 USDC | [0x227e…1777](https://basescan.org/tx/0x227e2f864d4910182cf46304b8a57105028cfb3cac71137f8e06a5246d571777) | 76399442 | 15:04:24 |

All receipts have status success. Read from chain after the borrow: collateral 0.002 cbZEC, debt 0.6 USDC, health factor 1.58, 0.4 USDC idle in the pool.

Supply, deposit and borrow were sent as MetaMask smart account transactions, so Basescan can show `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3` as the recipient. The LengoMarket events are in each transaction's Logs tab.

## Not done yet

- Repay, collateral withdrawal and supply withdrawal have not run on Base. They passed only in the simulation (`node scripts/base-zec.mjs`).
- Liquidation has only been simulated.
- The oracle owner and the market guardian are both the deployer wallet. There is no 48h Timelock on Base.
- Contract source is not verified on Basescan.
- Kann Audits has not confirmed that its review covers this Base deployment or cbZEC as collateral.
- The app change is local. Nothing is public until the team signs off.
