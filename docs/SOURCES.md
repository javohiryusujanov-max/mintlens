# Supplementary evidence in v0.7

CoinGecko remains the primary investigation source: token, market, pool and supported
liquidity-event data determine which follow-up is useful. Three optional tools add
evidence for a specific question. They share the existing six-request/fifteen-minute
limit. Failed attempts count; reading saved state and closing a memo do not.

| Tool | Fixed source and scope | What it cannot establish |
| --- | --- | --- |
| `verify_transaction_reference` | One `getTransaction` at the selected PublicNode or Solana mainnet RPC, for an actual saved L1 event or M1 report. | Missing/pruned history does not prove absence. A successful transaction alone does not prove a removal. |
| `observe_migrations` | `wss://pumpportal.fun/api/data`, `subscribeMigration` only, one 3–15 second session per investigation. One connection per local project; no reconnect. | No historical search or continuous monitor. No matching report means only none received in that acknowledged window. |
| `inspect_promotion_context` | Read-only `https://api.dexscreener.com/orders/v1/solana/{mint}`. | No payer identity, organic-demand measurement, active-ad guarantee or fraud verdict. Empty records describe this returned response only. |

These adapters require no key, wallet, signature or purchase in the demonstrated setup.
Shared services can throttle, restrict history or change availability. There is no paid
fallback. `SOLANA_RPC_PROVIDER=publicnode` is the default; `solana` selects the other
fixed host. Arbitrary endpoints and signatures are not accepted as tool arguments.
Paid trade/account streams are not subscribed to. These agent tools run locally in
the host-AI workflow. The public explorer also supports a separate, read-only browser
workflow: three CoinGecko reads, a fixed PublicNode `getAccountInfo` check and DEX
Screener order records on lookup. Its optional PumpPortal window lasts ten seconds;
only a signature received for the current mint can reach the matching RPC decoder.
The public UI and export retain unavailable/partial states, source capture times and
fingerprints. Public budgets are twelve CoinGecko and eight supplementary requests
per minute per browser, with two-minute snapshot caching; these do not alter the
local AI investigation's six-request budget. Raydium decoding and a complete boost
history remain unsupported in the original December 10 explorer release. The follow-up
below adds explicit historical references, current boosts and Raydium AMM v4 pool checks.
Approved orders are neutral promotion context, without
developer/payer attribution.

## December 10 follow-up: live evidence and historical references

A successful mainnet Pump.fun → PumpSwap migration has now been decoded and its exact
mint/pool relationship corroborated by CoinGecko. The transaction is
`LQ7aFU7BRrZDno15WU5xepLV2wr1mHEfpmBKta77CAey4cMXMFBcjgeL64g7zuwxCZUjGDEMJbGYNsiBA1uaqMK`,
slot **479701124**, chain time **2026-12-10T06:36:54Z**. The reviewed, bounded receipt is
[`verified-mainnet-migration.json`](../evidence/capabilities/verified-mainnet-migration.json).
Raw responses remain private. A separate three-minute PumpPortal test acknowledged the
subscription but received no report; this receipt is RPC evidence, not a fabricated
PumpPortal match.

The public UI accepts a historical transaction signature for its current inspected
mint, validates the 64-byte base58 identity before I/O and checks it against the same
pinned decoder. Submitted references have explicit provenance and never become saved
stream records. They share the supplementary budget and cached-result rules. A valid
signature alone, wrong mint, failed transaction or missing archive remains unverified.

The local AI workflow can also check an explicitly submitted historical signature
against a successfully verified PumpSwap pool source **F1**. Its provenance is
`submitted_signature_for_checked_pool`, not a fabricated CoinGecko event or PumpPortal
report. A creation-time CoinGecko event page for the real example was valid but empty.
Case `5038e732-bf85-4198-b25b-cd1b897de7a6` used its last request to independently
verify the already recorded candidate against F1, then closed with a cited
`migration_instruction_observed` finding within **six provider requests**. Missing
event coverage was preserved. The decoder now handles both official `migrate` and
`migrate_v2` layouts with their distinct account indexes.

The separate current-boost check calls the fixed DEX Screener token-pairs endpoint.
It checks Solana/base-token identity, avoids adding the same token's count across
pools, and preserves missing/conflicting readings. It does not count purchases or
identify payers. The documented public endpoints do not guarantee complete past boost
history. A live test returned ten current boost units for
`6icJeJwPdPdfRH9teSJDzsbMSzyRo9aHzP6TW3dihpos`, while the orders response's boost list
was empty. Those observations have different coverage.

The Raydium check uses the official `raydium-amm` source revision
`9c54069c6bd86d52cd6622705b98c274ee33ba4a`, `program/src/state.rs` SHA-256
`52ce5407aa5343d93965c8ab20861e4aaf62dbb84f73f047dc666d73d14998d8`.
It verifies the RPC owner, initialized 752-byte AMM v4 account and exact mint at the
pinned offsets. Mainnet pool `58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2`
matched the USDC quote mint, and CoinGecko identified the venue as Raydium. This proves
the destination pool relationship, without proving a launchpad-origin transfer or LP
burn. CPMM and CLMM use different layouts and are outside this decoder.

To repeat the standalone capability check with at most two provider requests:

```sh
node scripts/check-migration.mjs 2E1DgiUrScj78WEtumJxLDZ5jpqBiFvBA9srUHaHpump LQ7aFU7BRrZDno15WU5xepLV2wr1mHEfpmBKta77CAey4cMXMFBcjgeL64g7zuwxCZUjGDEMJbGYNsiBA1uaqMK
```

This explicit live check is not extra query capacity for an active or exhausted AI
investigation. It creates no AI case or memo. Future provider results can differ.

## Decoder scope

The decoder uses a minimal pinned subset of the official
[Pump IDLs](https://github.com/pump-fun/pump-public-docs/tree/e244b35ba70864c029411e81ed1bbd4dee4d2926/idl).
Revision: `e244b35ba70864c029411e81ed1bbd4dee4d2926`.

| Interface | SHA-256 of the referenced official IDL |
| --- | --- |
| `pump_amm.json` | `b7d8c57a4d9c4dd0109a9ab893052352333252d4eedced10ac091d4d66cab89b` |
| `pump.json` | `a6c28543705f154d55215f6b12ecebdd1208bde6b68ea3b0dd30021b522a09c7` |

PumpSwap withdraw checks the program, discriminator, instruction shape, positive LP
input, pool and token accounts. Pump.fun migrate checks its program, mint, destination
pool and AMM relationship. Signature, slot, block time and transaction outcome are
checked for conflicts. Versioned address-table keys are resolved. Inner instructions
require a complete invocation trace, matching depth and successful ancestors; a rolled
back instruction supplies no positive operation fact. Meteora DAMM v2 currently has
transaction-outcome checks only.

`withdraw_instruction_observed` / `migration_instruction_observed` require a positive
matching decoded instruction fact. An instruction's minimum-output arguments are not
actual received amounts. RPC corroboration trusts the selected provider; this is not
an independently replayed ledger proof. Hashes bind a capture to its saved response,
but cannot prove that a provider was correct or that arbitrary AI prose is true.

## Reproduce selectively

Start a case and inspect its available facts, pools and remaining budget first:

```sh
npm run investigate -- start <mint> "A focused question"
npm run investigate -- get <id>
npm run investigate -- follow <id> <returned-pool> "Why this check helps"
npm run investigate -- events <id> <checked-pool> "Why event evidence helps" <since-ISO> <until-ISO> 1
npm run investigate -- verify <id> L1 <returned-event-id> "Corroborate this reference"
```

The sequence above uses all six requests. An alternative question may spend its three
remaining requests on a prospective migration observation, a check of a received M1
signature and promotion context:

```sh
npm run investigate -- migrations <id> "Observe this mint during a bounded window" 10
npm run investigate -- verify <id> M1 <received-signature> "Check this received report"
npm run investigate -- promotions <id> "Add neutral promotion-order context"
```

Do not run the second sequence after exhausting the first. If no migration report
arrives, there is no M1 signature to verify. Repeated requests reuse saved evidence;
interrupted or failed entries never become an uncharged retry. The tool result supplies
the available IDs. Raw responses stay in ignored local storage; UI views omit them.

## Evidence as of December 9, 2026

- Offline fixtures cover matching withdraw/migrate instructions, failure, missing
  history, wrong identities, slot disagreements, address tables, truncated logs and
  ancestor rollback. Fixtures are synthetic, not mainnet demonstrations.
- Real case `d4698f84-ed6d-48f5-ae52-edbe00c10b7e` used six requests: initial three,
  checked PumpSwap pool, one October 16 event page and one RPC check. CoinGecko returned
  one dated removal; the RPC returned no transaction. The memo retains provider-only
  evidence and unresolved cause. No positive operation fact was generated.
- A separate live five-second PumpPortal session was acknowledged and returned no
  matching mint reports. A DEX Screener lookup returned zero valid order records.
- Positive mainnet instruction decoding and an actual matching live migration report
  remain unverified. The captioned video shows the earlier dated interface cases; the
  December 9 transaction case is inspectable separately in the public walkthrough.

Technical evidence is recorded in
[`evidence/capabilities/supplemental-v07.json`](../evidence/capabilities/supplemental-v07.json).
