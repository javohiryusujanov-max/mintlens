# Public explorer verification — December 10, 2026

Tested the deployed [MintLens explorer](https://mintlens-solana-research.redlatte4.chatgpt.site/#explorer)
in Chrome, after publishing Site commit `dec1a916a60d0c6371d762b831fca7b96fe99be1`.
The three mints were randomly selected from a fresh CoinGecko/GeckoTerminal Solana
trending-pool response, rather than from the application's presets or test fixtures.
These are dated observations, not a guarantee of future provider availability.

| Mint | CoinGecko | Solana RPC | DEX Screener orders |
| --- | --- | --- | --- |
| `7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump` — TWO | 3/3 sources available | Confirmed mint account at slot 479677682 | 1 approved order; neutral promotion label |
| `nHNRQxyPyqb5DJrKgV9e3rkgqUgZ2wW1iqm3tkMaFDJ` — JOSE | 3/3 sources available | Confirmed mint account at slot 479678068 | 1 approved order; neutral promotion label |
| `Dz9mQ9NzkBcCsuGPFJ3r1bS4wgqKMHBPiVuniW8Mbonk` — USELESS | 3/3 sources available | Confirmed mint account at slot 479682350 | 6 approved orders among the returned records; neutral promotion label |

The public browser error log was empty during these tested lookup and migration
flows. No application crash or CORS failure was observed. CoinGecko remains the source
of price, market-cap and sampled-pool figures; RPC and promotion data are separate.

## Attribution and evidence

**Powered by CoinGecko API** is visible in the lookup card, beside the market metrics
and in the footer. E1–E3 identify the actual CoinGecko token-info, market and pool-page
responses. R1 and D1 receipts retain the fixed endpoint, capture time and SHA-256
response fingerprint. A hash binds captured content; it does not establish provider
truth or token safety. Market caps missing in the initial live test stayed unknown.

## Migration evidence

The public ten-second PumpPortal test for TWO acknowledged the free migration
subscription. Its acknowledged window was `2026-12-10T05:14:10.296Z` through
`2026-12-10T05:14:18.899Z`, with zero matching reports and no browser errors.
The UI said **No matching reports in window**, without claiming a rug or ruling out
an earlier migration. Provider reports require a matching successful, decoded RPC
transaction before the UI can display **Verified PumpSwap migration**.

The positive decoder path is covered by explicit synthetic tests. A positive mainnet
migration was not received or independently decoded in this QA. Raydium decoding is
unsupported. DEX Screener order records do not identify the payer or establish a
complete boost/advertising history.

## Failure behavior and automated checks

In the browser preview, submitting a different invalid mint displayed an explicit
validation error and removed the previous token's figures. There was no sample-data
substitution. Public API tests reject synthetic, replay and zero-source research
reports. RPC/CORS/network failures, HTTP 429, malformed responses, missing history,
identity mismatches, empty valid order responses and partial invalid order responses
remain distinct. Only a report captured for the current mint can reach migration RPC.

All **101 offline tests** passed. The production build passed with **20 allowlisted
assets**, without private configuration or raw local state. Desktop layout and source
receipt expansion were checked. A requested mobile viewport override did not change
the reported viewport; it was reset, and mobile browser verification is not claimed.
