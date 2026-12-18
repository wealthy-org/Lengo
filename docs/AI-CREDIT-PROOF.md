# Lengo AI Credit (Raeto rail) · cycle proof · 18 Dec 2026

Wallet: `0x9178B573219C55586BbAf51Ecb24ACfb27BB7681` · Robinhood Chain mainnet (4663) · market WETH/USDG `0x8f1CDFEa078D84d0a2f974c658f71CF4B54c5900`

| Step | Tx | Time (UTC) | Result |
|---|---|---|---|
| Borrow 0.8 USDG | [0xe109…43a4](https://robinhoodchain.blockscout.com/tx/0xe109e4a3d57b86c2d8522c8670ce6c62e963ad7accaea2a256f6b06a06db43a4) | 08:31:24 | success |
| Borrow 0.05 USDG | [0xf3fe…0ec5](https://robinhoodchain.blockscout.com/tx/0xf3fec4e00c8ed5eac419fa3b27f909832bdb3770d47cb228f5612d841ed10ec5) | 08:35:04 | success |
| Transfer 1.0 USDG → Raeto payTo `0xf0cc…36bf` | [0xbbd0…8297](https://robinhoodchain.blockscout.com/tx/0xbbd0bfea99b87d6e2ac57771fb0a95bd2441a3a0227e34fa70b7e87a216e8297) | 08:37:47 | success, block 140992050 |
| Raeto console, same wallet | screenshot | ~08:40 | balance $0.00 → **$1.00** |

Verified from the receipt: one USDG `Transfer` of 1.000000 from the wallet to `0xf0cc2fe5a90a3bb784de818f6e2061fd99c236bf`, which matched `/v1/agents` payTo and `/health` treasury at send time.

Prep (wrap 0.0011 ETH, approve, deposit WETH) ran from `research/ai-credit/prep.sh` before the borrows. Position after the cycle: debt ≈ 1.05 USDG, HF ≈ 1.74.

Notes
- An earlier MetaMask borrow attempt ("Interaction failed", id 0xdc73d…01e09) never reached the chain. Likely a stale MetaMask nonce after txs sent from the terminal.
- The wallet is an EIP-7702 MetaMask smart account (delegated to SemiModularAccount7702).
- Feature is behind `NEXT_PUBLIC_AI_CREDIT=1`; nothing committed or deployed. No public "AI Credit live" claim until the team signs off.
