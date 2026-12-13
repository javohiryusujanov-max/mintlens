# Pool selection and public provider audit — December 13, 2026

## Reproduced behavior and diagnosis

The public production diagnostics returned HTTP 200 from `/api/research` and
`/api/rugcheck` for Wrapped SOL and the current Migration example. Both upstream
RugCheck report requests also returned HTTP 200 and passed normalization. This
is a current observation, not proof of what happened at the user's earlier 14:27 UTC
visit. Browser requests use the same-origin proxy; browsers do not call RugCheck
directly. An upstream 429 is separate from the proxy's HTTP status.

Both returned RugCheck reports had `markets: null`; Wrapped SOL also had
`topHolders: null`. No matching LP reading can be invented from these reports.
The parser now accepts missing/null optional sections while retaining mandatory
mint identity and validation of any fields actually used. Invalid identity, JSON,
report shape, timeout, HTTP failure and transport failure remain distinguishable.

## Pool selection

A successful lookup was previously stored only by mint. A later lookup could replace
its report ID, invalidating an earlier browser even within the intended ten-minute
binding period. Recent report versions are now retained separately, bounded to 50
entries per instance. Sites also retains the sanitized, validated report in the
shared edge Cache API for ten minutes. This prevents a different stateless Worker
instance from rejecting a legitimate next request. Cached bindings must still
match report ID, mint, age and returned pool membership. Pool and history reads still require the exact mint and returned pool.
After expiry, eviction or server restart, the client performs one coalesced lookup
refresh and retries the read once. If the pool is absent from the new sample, it
reports that limitation rather than silently substituting another pool.

Check pool now immediately selects its row and the adjacent chart. It fetches a
separate checked-pool observation and exact-mint candles, each retaining its own
capture time. Selection/generation guards reject late responses from older clicks.
No dialog or manual re-search is required. Market math, raw candle units, quote
scaling, transaction decoding and snapshot fingerprint definitions are unchanged.

## RugCheck cache and cooldown

Successful reports have a five-minute TTL. Requests coalesce per mint. On failure,
a same-mint success may be reused for at most one hour with its original capture
time and an explicit stale label. Repeated failures use 30/60/120/240/300-second
cooldowns, or a longer upstream Retry-After. Refreshes during a cooldown perform
no upstream request. The cooldown controls the next eligible read; it does not
start background polling. Sites shares normalized cache entries through the edge
Cache API where available; local/Vercel fallback is bounded per process.

## Migration and pool coverage

The Migration example automatically checks its saved transaction reference. A
green state still requires successful RPC decoding for the exact mint and matching
PumpSwap destination. PumpPortal is a separate prospective listener; an unstarted
listener does not contradict an RPC-verified historical migration.

Token images come from identity-matched CoinGecko included metadata and fixed HTTPS
CoinGecko/GeckoTerminal image CDNs, with letter fallbacks. A provider logo does not
establish token legitimacy. Human provider labels replace source IDs in the UI;
original machine identifiers remain in exported evidence.

A CLMM warning flags reported liquidity >= $100 million and a reported liquidity /
24h-volume ratio >= 100, using a $1 denominator floor. Missing volume is unknown,
not zero. It preserves original values and explains its thresholds. It cannot prove
spoofing, out-of-range reserves, active tick liquidity or executable depth. Default
ordering prioritizes reported activity and places flagged pools last; it does not
label any pool trusted. Jupiter routes may span pools and are not assigned as the
executable depth of a single CoinGecko pool.

## Validation

Offline regressions cover optional fields, identity rejection, five-minute cache
reuse across API instances, Retry-After and exponential cooldowns, retained report
versions, automatic bounded retry, rejected mint/pool substitutions, image-host
restrictions and non-mutating heuristic ordering. Live Chrome checks confirmed
logos, exact pool/chart selection, rapid selection, mobile/tablet fit, automatic
historical migration verification and pool recovery after restarting only the
local server while retaining the open browser report.

## Finalized migration receipt — December 13 follow-up

Public keyless RPC availability varied by request location. A current live mainnet
read at finalized commitment returned HTTP 200, slot 480996131 and a matching
`migrate_v2` instruction. The payload SHA-256 is
`ecf8c8bc5ed89c015fb37f8cc335d397c3a6aee4bb7b9504e88e2c15f75588ca`.
The original capture time is `2026-12-13T18:48:24.690Z`; chain time is
`2026-12-13T11:46:25.000Z`. The complete real RPC response is published with the source.

The public preset now uses this explicit historical receipt. Server code verifies
its payload hash, finalized capture metadata, signature, exact mint, successful
execution, pinned instruction layout and PumpSwap destination before returning a
verified result. No saved `instructionVerified: true` flag is trusted. The browser
labels it Cached finalized receipt, shows the original capture time and links both
the raw receipt and public chain explorer. This default check makes zero RPC reads,
so a cold instance or RPC outage does not erase a finalized historical operation.

The explicit live recheck is separate and reserves two RPC reads. Unavailable or
missing RPC history can retain the genuine historical proof with a visible latest
attempt status. A returned failed, mismatched or nonmatching transaction suppresses
green. Such conflicts are shared across instances for an hour and are not replaced
by the favorable archived result on the next preset click. No other mint/signature
can use this receipt. Current pool-sample coverage and historical migration evidence
remain separate; chart markers still require the matching selected pool.

Tamper, failed execution, wrong mint/signature/destination, future capture, invalid
source metadata, cold-server outage and contradictory-live-response regressions are
included. The cached receipt proves the historical operation within the observed
RPC evidence; it does not establish token safety or later liquidity changes. A hash
binds the captured bytes, not independent truth about the provider.
