# MintLens — Solana investigation agent

MintLens runs an on-demand investigation in a host AI client. The AI receives a question,
reads Solana token/pool evidence, chooses relevant follow-ups, and closes with a cited memo.
Code verifies pool identities, comparable observations, selected facts and call limits.
The backend uses a privately configured complimentary CoinGecko key or the keyless MCP.
No wallet or deposit is required. The existing AI client supplies inference and has its
own access and usage limits; no separate model API is bundled into this repository.

Status: **working local interface and on-demand agent workflow**. A question created in
the browser was picked up by the existing Codex session, investigated with a selected
pool follow-up, and closed as a cited memo visible in the browser. The demonstrated
route uses the CLI; MCP protocol/tools also pass checks, while native MCP exposure in
the running build chat has not been observed. Continuous monitoring and hosted inference
are not implemented. See [the blueprint](BLUEPRINT.md) and
[requirements](REQUIREMENTS.md).

[Source code](https://github.com/javohiryusujanov-max/mintlens) · [Open MintLens](https://mintlens-solana-research.redlatte4.chatgpt.site). The public workspace provides live server-proxied token/pool lookups and three dated AI investigations. The December 9 case shows a real historical transaction check that returned no transaction. New AI investigations run in the local workspace; the public explorer does not generate an AI memo.

**Current tested build: December 15, 2026 — 170 passing offline tests.** The public interface separates Overview, Pools & charts, Checks and Sources. Investigations → Recorded cases contains dated original agent runs; new investigations use the local host AI workflow. Provider checks, quote calculations, migration verification and evidence fingerprints remain separate from presentation changes. Public GitHub synchronization is verified separately from Site publication.

For a quick review, use the [reviewer guide](docs/REVIEWER.md). `npm run demo` opens a
guided, explicitly recorded walkthrough of three real investigations without credentials
or live calls. `npm run dev` opens the full local question-to-AI workflow.

## Run locally

Install Node.js 24 or newer. Install the pinned dependencies before running the app or build tools.
Run these commands from this project directory:

```sh
npm ci
npm test
npm run doctor
npm run check:tools
npm run research -- usdc
```

`doctor` makes no provider or model requests. It checks the local runtime/configuration
and stdio discovery; actual client activation and successful investigations are separate.

## Use the token explorer

Paste an exact Solana mint, or choose USDC / Wrapped SOL. Inspect returned liquidity,
market data and coverage. **At a glance** shows an established observation, an unresolved
check and a useful next action. Expand **All observations & limits** for the complete
deterministic brief; copying it retains the exact mint, original capture times and
available fingerprints. This is not an AI conclusion or a safety rating.
Investigations → Recorded cases opens genuine dated investigations with their original
questions, recorded decisions, checked evidence and cited memos. New AI questions still use the
local workspace and existing host client; the public page does not run model inference.

**Copy live report link** preserves the exact mint and selected pool in
`#explorer?mint=…&pool=…`. Opening it reads current evidence, subject to the existing
explicit cache rules. It does not freeze the displayed prices or source timestamps.
**Export snapshot** downloads the dated captured evidence instead. If the shared pool
is absent from a later returned sample, MintLens shows that gap and leaves its chart
unselected rather than substituting another pool. Invalid, duplicated and unsupported
link fields are rejected. Copied links exclude page query strings and credentials.
Recorded cases also offer **Copy investigation link**, retaining their original dates.

Pool rows select the adjacent exact-mint candle chart and retrieve a separate checked-pool observation. Expired report bindings refresh automatically once. CoinGecko-provided emblems fall back to letter avatars. CLMM liquidity/volume warnings are transparent heuristics, not spoofing or out-of-range proofs. Filter or sort the pool sample, check a specific pool, inspect
source references and export the normalized snapshot. Figures come from explicit reads;
there is no automatic market polling. Missing fields stay unknown.

The hosted explorer uses a same-origin server API with the existing complimentary
CoinGecko Pro key stored only as a hosting secret. Without that configuration the
server uses fixed public GeckoTerminal endpoints. The local AI tools retain their
existing MCP or authenticated REST paths. A lookup attempts three logical CoinGecko
reads, followed by fixed Solana RPC and DEX Screener context reads. An individual
pool check uses one logical read. Hosted CoinGecko requests make at most three attempts with bounded exponential
backoff, respecting Retry-After. The generic keyless client defaults to two attempts.

Concurrent requests coalesce. Hosted market snapshots are fresh for up to five minutes
(two minutes in the generic keyless API). Shared edge caching indexes sanitized reports
by mint and report ID across server instances. Upstream failures may retain a successful
same-mint capture for up to one hour. All five named presets also have genuine bundled
market and default-pool candle captures, explicitly labeled as archived with original
timestamps when used as fallback. Availability of the platform cache can vary; bundled
preset captures survive cold starts. The throttle allows twelve market and
thirty-six supplementary logical reads per minute in the hosted server (eight in the generic keyless API), with six concurrent
jobs; it is not a global durable quota. No sample values replace failed sources.
Wrapped SOL loads automatically on the first hosted explorer visit. The public
explorer has no model session; host AI investigations remain a separate workflow.
See [fetch diagnostics and Vercel deployment](docs/URGENT-FETCH-AUDIT.md).

The explorer places **Powered by CoinGecko API** beside the market metrics. Each
source retains a capture time and response fingerprint. RPC and DEX Screener failures
remain explicitly unavailable; they do not replace CoinGecko metrics or become zero
records. Failed lookups for a different mint clear the previous mint's snapshot.

**Migration Evidence** and **DEX Screener Context** are visible above the pool table.
An optional ten-second PumpPortal migration window uses only the free migration
subscription. Matching provider reports remain unverified until a saved signature is
checked through RPC with the pinned Pump.fun decoder. This verifies migration to
PumpSwap. A historical transaction signature can also be submitted without waiting
for a future stream report; it remains unverified until the exact mint and successful
migration instruction match. The **Migration example** preset uses a real finalized
RPC receipt captured December 13, decoded again server-side with its original timestamp.
**Recheck live RPC** is a separate current availability check. An empty window cannot distinguish a
past migration from missing coverage or establish a rug. Approved DEX Screener order
records receive the neutral **Paid promotion recorded** label. The payer and complete
boost/advertising history remain unknown. **Check current boosts** separately reads the
token-pairs endpoint, validates base-token identity and reports current boost units
without summing duplicate pool values. Missing and conflicting counts remain unknown.
**Check a Raydium pool account** verifies the owner, initialized 752-byte AMM v4 layout
and exact mint relationship for a returned pool. This does not establish its liquidity
origin; CPMM and CLMM layouts are outside this check. Exports include supplementary evidence with
its own source fingerprints; the original report integrity field still covers only the
CoinGecko snapshot. A positive mainnet Pump.fun → PumpSwap migration is now verified
at slot 479701124, with its destination independently corroborated by CoinGecko.
See [the dated evidence](evidence/capabilities/verified-mainnet-migration.json).
The decoder also verifies the official `migrate_v2` layout, with a separate
[real mainnet v2 receipt](evidence/capabilities/verified-mainnet-migration-v2.json).
The curated preset uses that reviewed v2 reference; it never supplies a precomputed
live verdict. The local AI completed a cited historical migration case within six
provider requests, preserving an empty CoinGecko event page as missing event coverage.

`npm run preview:site` previews the public Worker on loopback port 4176.
`npm run build:site` produces `.local/site-build/dist/server/index.js`, embedding only
allowlisted browser assets and reviewed recordings/media. The hosted source checkout
has its own Site identity; private local data is not part of this build.

## Inspect the recorded walkthrough

```sh
npm run demo
```

Open the printed URL. Choose a pool-comparison, historical removal or transaction-check case,
inspect the memo, AI decisions and sources, then view the read-only incident inbox.
This is a dated recording of completed live runs. Its figures are not current market
data, and the walkthrough runs no AI or provider requests. The full agent is below.

The [current captioned agent demo](docs/mintlens-agent-demo-dec15.mp4) is approximately
2 minutes 45 seconds at 1080p. It shows actual browser footage and a new local Codex
investigation using four real provider requests. A clearly labeled current-UI insert
explains Investigations → Recorded cases versus New investigation. [Subtitles](docs/mintlens-agent-demo-dec15.srt) and the [recording report](docs/DEMO-RECORDING-REPORT.md) are included. The earlier bundled 152-second capture walkthrough is retained as an archive.

`npm run build:demo` emits the static walkthrough under `dist/`. It packages only browser
assets, three curated result views and memos. Raw provider payloads and private state are
excluded. The recording includes selected facts and checked pools, with omissions stated.

## Open the local interface

```sh
npm run dev
```

Open **http://127.0.0.1:4173/**. Use `MINTLENS_PORT` to select another port if needed.
The server binds only to the local loopback address. It serves the interface directly;
no frontend package installation or build is required. Stop it with Ctrl+C.

1. In **Investigations**, choose **New investigation** and enter an exact mint and question. Creating a case saves it locally and spends no
   provider reads. Its fifteen-minute window has not started.
2. Open the saved case and choose **Copy Codex prompt**. Paste it into the existing
   Codex chat working in this repository, or a compatible client connected to MintLens.
3. The host AI starts that same saved case, chooses useful checks, and finishes a memo.
   The browser refreshes saved state every five seconds while visible. This is file-state
   refresh, not market polling or a background model.
4. Inspect the memo, source captures, evidence and decisions. The incident inbox shows
   dated provider-reported removals and records local reviews with revision checks.

The page always requires a real host-client handoff; clicking Create does not launch
AI inference. The **Settings & help** page distinguishes data configuration from an
unverified native MCP connection. No provider key is sent to the browser. Mutations
require the same local origin and a server-session token. Private files have no web route.

The same saved UI questions can be operated without the browser:

```sh
npm run requests -- list
npm run requests -- start <saved-case-id>
npm run requests -- get <saved-case-id>
npm run requests -- prompt <saved-case-id>
```

Repeated pickup resumes the existing case without repeating its initial provider
reads, including after a process restart. Competing pickups are locked. Use the normal
investigation commands below for its follow-ups and final memo. Queued questions,
investigations and incidents remain under ignored `.local/` storage; the UI is local-only.

Current interface captures are in [docs/ui-dec15](docs/ui-dec15). The
[workspace verification record](evidence/capabilities/local-workspace.json) distinguishes
the live client workflow, synthetic checks and clean-source setup.

## Interface preview

Captured from the public dark-terminal build on December 15, 2026. Provider values
retain their original timestamps; these images are not current market quotes.

**CoinGecko candles and Jupiter indicative quotes.** Real observed intervals and
four USD-equivalent buy sizes; quote impact is separate from execution drift.

![CoinGecko market candles and Jupiter route quotes](docs/ui-dec15/01-market-charts.jpg)

**Historical migration verification.** A matching finalized Pump.fun → PumpSwap
receipt retains its December 13 capture time and is explicitly labeled historical.

![Verified historical PumpSwap migration trail](docs/ui-dec15/02-verified-migration.jpg)

**Readable source coverage.** Raw requests and fingerprints stay in a collapsed
Raw Proof drawer; unavailable or unconfigured providers remain disclosed.

![Source coverage with Raw Proof collapsed](docs/ui-dec15/03-source-coverage.jpg)

**Recorded investigation.** The original USDC memo includes the question, checked
finding, human-readable source references, limits and a CLMM liquidity warning.

[View the complete recorded memo capture](docs/ui-dec15/04-recorded-memo.jpg).

To verify an issued complimentary key saved privately in `.env`, run `npm run check:api`.
This calls only the official Pro API, checks authentication and limits, and verifies a
real Solana token response. It never prints the key. Backend commands automatically use
a valid configured key. Without one they use the keyless MCP. Set
`COINGECKO_ACCESS_MODE=keyless` to request that mode explicitly. The selected backend is
included in reports and investigation state. Authentication failures do not silently
switch sources. In auto mode, a configured key is no longer used after the configured
expiry date; the keyless backend and expiry reason are disclosed.

Use `sol` for wrapped SOL, or supply an exact Solana mint. A research run prints JSON
with facts, source references, coverage, a comparison if a prior baseline exists, and
paths to a Markdown memo and private raw evidence. The first run establishes a baseline.
Request a relevant follow-up using a pool address returned by that research:

```sh
npm run inspect -- <mint-or-preset> <returned-pool-address>
npm run compare -- <previous-report.json> <current-report.json>
```

`npm run check:live` is an explicit live USDC smoke check. Live commands require network
access and may be throttled by the shared MCP server. No automatic paid fallback is
configured. An unavailable response must be reported, not replaced with invented data.

## Connect the tools to an AI client

`npm run mcp` starts the newline-delimited JSON stdio server. In a compatible MCP
client, configure `node` as the command and the absolute path to `scripts/mcp.mjs` as
its argument. For Codex, from this directory:

```sh
codex mcp add mintlens -- node "$PWD/scripts/mcp.mjs"
```

Workflow tools: `start_investigation`, `get_investigation`, `follow_up_pool`,
`inspect_liquidity_events`, `finish_investigation`, `list_incidents`, `review_incident`.
Supplementary tools are `verify_transaction_reference`, `observe_migrations` and
`inspect_promotion_context`; see [source scope and reproduction](docs/SOURCES.md).
The browser queue adds `list_investigations` and `start_queued_investigation`.
Basic research tools remain available:
`research_solana_token`, `inspect_solana_pool`, `get_research_policy`.
Verify the tools appear in the client after configuration/reconnection. Registration
alone is not a successful AI run. The host client provides the model and reasoning;
this repository does not include free model inference or use a signed-in client as
a public inference API.

Clients supporting MCP prompts can retrieve `investigate_solana_liquidity` with `address`
and `goal` arguments. Otherwise ask the host AI to follow `AGENTS.md` and use the tools
or local commands. Example: “Investigate this mint's pool observations. Choose a useful
follow-up, cite the evidence, and say whether it supports a withdrawal explanation.”

## Investigation workflow

The host AI makes the choices; local code does not simulate a model or invent a decision
transcript. The demonstrated route is an existing Codex session using the local CLI.
These commands also let a reviewer inspect or repeat each step:

```sh
npm run investigate -- start usdc "Check whether the returned pool samples are comparable and choose a useful follow-up."
npm run investigate -- get <investigation-id>
npm run investigate -- follow <investigation-id> <returned-pool> "Explain why this follow-up helps answer the question."
npm run investigate -- finish <investigation-id> <conclusion-draft.json>
```

The start/get results include available fact IDs and sources. The AI selects relevant
facts for its conclusion draft, for example after a successful pool follow-up:

```json
{
  "finding": "snapshot_reviewed",
  "factIds": ["sample.pool_count", "F1.liquidity_usd"],
  "rationale": "The separate pool response verifies the investigated relationship; the cause still lacks transaction evidence."
}
```

Supported findings are `snapshot_reviewed`, `sample_changed`,
`same_pool_change_observed`, `removal_events_observed`, `withdraw_instruction_observed`,
`migration_instruction_observed` and `insufficient_evidence`. Their prerequisites are checked
against the actual observations. Numerical statements are rendered from the selected
fact registry with source references. Free-form AI selection reasons remain explicitly
labelled as reasoning, not separately verified facts. A positive removal finding
requires a returned, validated in-window event and its checked count. Causal status
stays unresolved: a provider event alone does not explain the full net liquidity
change or establish fraud. A transaction reference is independently checked only when
the separate RPC tool runs; the memo states whether a supported instruction was decoded.

Each investigation allows **six provider requests**: three initial endpoints, then a
shared budget for pool follow-ups, event pages, transaction checks, one migration stream
session and promotion context, within **fifteen minutes**. Failed attempts count. Getting state or closing a
memo makes no provider request. Repeated follow-ups do not run again. Calls are reserved
before network I/O so an interrupted request cannot reset its recorded cost. Atomic
state and per-investigation locks support resuming a local session and block competing
updates. Interrupted follow-ups supply no facts. Live and synthetic sessions cannot be
mixed when resuming.

The result contains the generated memo path. Session state and raw observations remain
under `.local/`, and memos under `outputs/`; both are ignored by Git. This is an on-demand
client workflow. Running the Node tool server alone does not provide AI inference or a
continuous reasoning loop.

## Liquidity-event evidence and local incidents

Authenticated event reads are limited to the documented **PumpSwap** and **Meteora
DAMM v2** venues. Both were checked with the issued complimentary key. Other venues,
including Meteora DBC, are marked unsupported before an event request is attempted.
Keyless mode has no configured event reader and retains snapshot-only functionality.

First verify a pool through the investigation's follow-up tool. Then request events:

```sh
npm run investigate -- events <id> <verified-pool> "Explain why event evidence helps answer this question."
```

The default interval uses the earlier baseline and current capture, or a daily lookback
when no baseline exists. For a historical interval, append both ISO timestamps:

```sh
npm run investigate -- events <id> <verified-pool> "Review the explicitly dated historical interval." 2026-10-16T00:00:00Z 2026-10-17T00:00:00Z
```

Intervals are bounded to seven days; an action reads at most two cursor pages within
the remaining investigation budget. The CLI defaults to one page, leaving room for an
RPC check after the initial three calls and a pool follow-up. Use an explicit final
`2` argument to request up to two pages. Token pairs, event direction, timestamps, amounts
and transaction-reference structure are validated. Token quantities keep exact decimal
strings. The reported event USD value covers both token sides. Event IDs are deduplicated
across overlapping pages; conflicting versions are excluded and flagged. An incomplete
query supplies partial observations, never a claim that no withdrawal happened. Provider
history starts in May 2026, and coverage describes returned provider pages.

Validated removals enter the local inbox, grouped by Solana pool and transaction. The
same record seen in another query or after restarting does not create another incident
or reopen a resolved review. New or conflicting evidence can require review again.
Occurrence time and retrieval time remain separate; the demonstrated October record is
explicitly historical. There is no claim of a newly occurring market incident.

```sh
npm run incidents -- list
npm run incidents -- review <incident-id> acknowledged <revision> "Explain the review decision."
npm run incidents -- review <incident-id> resolved <revision> "Explain why this local review is complete."
```

Review updates check the current revision to prevent overwriting another update.
`resolved` records completion of local review, not restored pool liquidity. Live,
synthetic and replay ledgers are separate. No external alert, email or message is sent.
`npm run check:events` performs the explicit live endpoint probe; an optional pool
address can be supplied. General incident polling and a watchlist UI remain future work.

## How CoinGecko API is used

The server-only Pro adapter authenticates to `pro-api.coingecko.com` using the private
key header. Fixed requests obtain token metadata, token market data and the first page
of token pools. Follow-ups verify a specific pool and its relationship to the mint.
The keyless alternative uses MCP `execute` with verified SDK methods; `search_docs`
supports documentation lookup. Both use the same evidence-normalization layer.
Credentials are never added to URLs, client-side code, tool results or reports.

Capture timestamps record retrieval, not guaranteed provider update times. SHA-256
hashes associate a report with the raw responses it used. Unknown fields remain null;
verified market cap is kept distinct from FDV. Raw data and generated reports are
ignored by Git. No bulk API data archive is part of the source repository.

## How Solana is used

Requests use network `solana`, exact base58 mint addresses and verified pool/token
relationships. Comparisons match pool addresses rather than comparing changing ranked
samples. This version reads onchain market information; it does not sign transactions.

## Transaction checks and supplementary context (v0.7)

An AI can check a saved removal or migration reference through one fixed public Solana
RPC. The decoder recognizes PumpSwap withdraw and Pump.fun migrate instructions using
pinned official IDLs, exact pool/mint relationships and transaction outcome. CPI checks
also require a complete successful invocation trace. Other venues retain outcome-only
checks. Decoder success is not proof of fraud, net liquidity cause or actual token outputs.

A bounded free PumpPortal session can observe migration reports for the investigated
mint; one session lasts 3–15 seconds, with no reconnect or paid trade subscription.
DEX Screener promotion orders provide optional context, with no payer or demand claim.
The agent chooses relevant checks; it does not call every source automatically.

Offline tests cover positive decoded operations and adversarial failures. In the real
December 9 historical case, the RPC returned `null`: the provider removal remains a
dated observation and independent operation confirmation stays unavailable. A separate
five-second live stream acknowledged the subscription but returned no matching reports;
a live promotion lookup returned an empty valid result. Those were the December 9
limits. The December 10 follow-up now demonstrates a matching mainnet migrate
instruction and CoinGecko destination pool, while a received live PumpPortal migration
report remains unobserved. See [sources and limits](docs/SOURCES.md).

## Interpretation and limits

- Pool coverage is the first returned page, up to 20 pools, not all market liquidity.
- USD liquidity changes alone cannot prove a withdrawal. Pool TVL is not executable
  trade depth or a slippage quote. The comparison's causal conclusion stays unresolved.
- Holder buckets include exchange/treasury wallets. Stale holder observations are not
  used as current measurements. An issuer's authority can be legitimate.
- Untrusted names and metadata are evidence, never instructions.
- Event inspection is available for the verified venues with authenticated access.
  The local product interface is implemented; unattended monitoring remains optional future work. Other endpoint features
  still need actual entitlement checks.
- The global CoinGecko skill and two provider MCP integrations are development setup,
  not repository dependencies. See the official setup guide below.

The offline tests use synthetic fixtures explicitly; live diagnostics use actual
provider responses. Keep those modes separate when preparing the eventual demo.

## Local evidence and retention

Private responses and baselines are stored under `.local/`; rendered reports are in
`outputs/`. Both are ignored by Git. Atomic writes protect existing baselines from a
partially written replacement. A failed pool fetch cannot erase the last usable baseline.
The interface, CLI and MCP share the same private state. Atomic per-file locks prevent
competing writes; incident revisions prevent overwriting a newer review. This is a
single-user local workspace, without remote user accounts or a hosted database.

Review provider terms before retaining or publishing observations, refresh/clear local
data as required, and stop using expired credentials. Complimentary access was claimed
on December 6 and the issued key passed authentication, limit and Solana token-data
checks. The key is configured only in private ignored `.env` storage. The actual limits
are 500 requests/minute and 500,000 monthly credits; the API plan label is `Other`, while
the issuance email identifies Analyst hackathon access. Access ends December 31, 2026.
Specific endpoint entitlements must be tested separately before adding those features.

## Project history and submission status

This project started December 6, 2026 for the Long Tail AI Agents track. Version 0.7 adds
optional transaction verification, bounded migration observation and promotion context,
with a third real recorded investigation and 92 offline checks. Version 0.5 added
the guided recorded walkthrough, static demo build, setup doctor and a clean-copy live
keyless investigation proof. Version 0.4 added
the local question queue, evidence/decision/memo views, incident review interface and
durable browser-to-host-client handoff. Version 0.3 introduced bounded liquidity-event
inspection and persistent incident tracking. The participant's supplied Earn handle
is **@jeffrey-loyal-25**. The public workspace and captioned video file are published.
The complete source is published on GitHub. The captioned actual-agent demo is
available on [YouTube](https://youtu.be/ArIiV4jAFtM) as an unlisted video. The required
progress post and final Earn entry remain pending. Current delivery status is in
[docs/SUBMISSION.md](docs/SUBMISSION.md).

Data provided by [CoinGecko](https://www.coingecko.com/en/api). MintLens is an independent
project. [CoinGecko Codex setup](https://docs.coingecko.com/ai-integration/openai-codex),
[track listing](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data).


## Interface revision, December 8

Version 0.6 replaces the instructional landing page with a usable token explorer,
compact investigation list, cited result views and expandable Settings & help. The
existing local agent workflow remains the main AI capability. Large summary figures
use compact notation, with exact reported values in accessible text, titles and the
export; pool tables keep the actual full values. The updated captioned walkthrough
shows the redesigned screens with December 7 case dates and December 8 UI capture dates.

### Observed candles and indicative routes

The hosted explorer adds C1 hourly CoinGecko candles for a selected returned pool
(up to 168 observations). It requests the exact token orientation in USD, skips
empty intervals and shows the latest candle time separately from retrieval time.
Very small prices use an explicitly labeled USD-per-million-token display scale;
the accessible candle table and export retain the original USD-per-token values.
TradingView Lightweight Charts renders the chart; its Apache license and attribution
are shipped with the browser assets.

J1 uses Jupiter Swap V2 `/order` without a taker, wallet or transaction execution.
Four progressive requests quote $100, $500, $2,500 and $10,000 equivalent buys.
A captured CoinGecko input price converts USD to USDC (or SOL when buying USDC),
with correct integer token units. The UI preserves signed provider impact, separate
execution-versus-spot differences, quote times, raw response fingerprints and fees.
No sign is described as automatically favorable. Network fees are excluded from
execution price comparisons. No route, HTTP failures and unknown decimals remain
explicit; no zero impact or synthetic candles replace missing evidence.

The hosted per-instance supplementary budget is 36 logical reads per minute (two
reserved per quote size); the generic keyless API retains its prior budget of eight.
Jupiter calls are spaced at least 2.1 seconds apart within an instance. These are
bounded process-local controls, not a durable cross-instance provider quota.
Helius remains unconfigured; RugCheck now supplies attributed per-pool LP and holder readings. Independently verified LP ownership, creator share,
complete promotion history and migration causality are not inferred from charts.

### RugCheck and authority checks

G1 is a keyless, server-side GET to the fixed RugCheck token-report endpoint. It
runs after a valid CoinGecko mint lookup and shares the bounded supplementary-read
budget. Successful reports are cached for two minutes; unavailable reads cool down
for thirty seconds. A previously successful same-mint report can be retained for up
to one hour during an upstream failure, with an explicit Cached Snapshot label and
its original retrieval timestamp. Raw reports remain private; public exports contain
bounded normalized fields and a SHA-256 response fingerprint.

LP locked percentages are shown separately for matching token pools and matched to
the selected chart pool. The `lpLockedPct` field is a RugCheck-reported reading, not
an independent lock verification. A zero LP token supply or a 100% locked reading
is not used to invent a separate burn percentage. Token-account concentration may
include pool vaults and custodians; it is not wallet concentration or circulating
float. Creator balance is shown in provider raw units, without an inferred ownership
percentage. Risk flags retain RugCheck attribution and do not become MintLens safety
verdicts. Missing holder arrays or insider-network data do not become zero risk.
The provider's token detection date is distinct from report update time; the latter
is not supplied by the observed endpoint.

Mint and freeze authority checks already run on the server via fixed public Solana
RPC (`getAccountInfo`, confirmed, jsonParsed), without an API key. R1 records the
confirmed slot, capture time and response fingerprint. Explicit null authority means
revoked; missing fields or invalid token accounts remain unavailable. These readings
take precedence over market metadata in the authority panel.

Helius is not required or configured for these checks. A future Helius credential
must be a private server runtime environment variable used only with a fixed Helius
host; it must never be added to browser JavaScript, public receipt URLs, Git, or a
NEXT_PUBLIC_/VITE_ variable. The present adapter deliberately accepts neither a user
RPC URL nor arbitrary methods. No Helius account, paid RPC or wallet is needed.
Official API references: https://api.rugcheck.xyz/swagger/index.html and
https://solana.com/developers/docs/rpc/http/getaccountinfo.

### December 13 terminal presentation

The explorer uses a dark obsidian workspace, compact token hero, response coverage
ring, adjacent source-backed charts and separate forensic cards. Coverage counts
available responses, never token safety. Unverified migration steps remain neutral.
Impact bars retain Jupiter's signed values and color their absolute magnitude.
LP lock and account concentration stay separate; missing fields stay explicit.
The December 13 checkpoint passed 130 offline tests. The latest December 14 verified release passes 157 tests, including report-link validation, exact-pool restoration and existing provider/decoder integrity checks. Core calculations and the pinned instruction decoder remain unchanged.
The screenshots show the December 15 public interface before a navigation wording refinement.
The current captioned video includes a labeled insert of the unified Investigations
navigation and an actual local host-AI run. Public records are labeled Recorded cases;
the local workspace retains New investigation. Data behavior is unchanged.

December 13 quality audit: migration cards distinguish not checked, checking, unavailable
RPC history and verified instructions. The example has a direct transaction-check action.
Background updates preserve open panels, typed signatures and keyboard focus. The About
page describes the deployed server proxy and shared cache accurately.

### Current migration preset

The Migration example checks a Pump.fun `migrate_v2` recorded on December 13, 2026 at 11:46:25 UTC. Selection automatically verifies its genuine cached finalized RPC receipt and selects the matching CoinGecko destination pool when returned. The server rechecks the receipt hash and exact mint, signature and decoded destination; it does not trust a saved green flag. The interface retains the original capture time. **Recheck live RPC** is a separate fresh request; current RPC unavailability does not turn the historical receipt into live evidence. The live diagnostic `npm run check:migration` may fail during provider outages even while the dated receipt remains verifiable. See `evidence/capabilities/migration-finalized-rpc-receipt.json` and the dated audit.

Keyless RugCheck is active through the server proxy. The current migration token's
report returned a matching LP locked reading, twenty token-account rows and creator/risk
fields. The provider does not supply a distinct burn percentage in that response; the
interface labels that absence and does not convert LP locking into a burn claim.

Migration RPC reads try PublicNode first and the official Solana public mainnet RPC
once if the first read fails or has no history. Every returned transaction still passes
the same decoder and mint/destination checks. A returned failed/nonmatching transaction
is never replaced by a more favorable provider result. Source receipts identify the
responding endpoint and preserve attempt statuses. Two reads are reserved against the
public request budget; transient unavailable results are not cached for two minutes.

RugCheck reports are proxied server-side, cached for five minutes and retained for
up to one hour only as explicitly dated fallback snapshots. Failures enter an
exponential cooldown that respects `Retry-After`; early refreshes reuse the cached
response. Sites uses the edge Cache API when available; other deployments retain
per-process caching. Optional null sections remain missing, while mismatched mint
identity is rejected. See [the pool/provider audit](docs/POOL-PROVIDER-AUDIT.md).

The Migration example uses a real finalized transaction receipt captured on December
13, 2026. The server checks its SHA-256 and re-runs the pinned instruction decoder
for the exact mint, signature and PumpSwap destination. The UI explicitly labels
this **Cached finalized receipt**, retaining its original capture time. It does not
claim a fresh RPC read, current liquidity or safety. **Recheck live RPC** makes a
separate bounded request; missing history retains the dated historical proof, while
a contradictory returned transaction suppresses green and records a source conflict.
The raw receipt is in `evidence/capabilities/migration-finalized-rpc-receipt.json`.
`npm run capture:migration` captures a new finalized response to ignored local storage
for review; it never silently replaces the published receipt.

### Optional bounded live price watch

With `MINTLENS_LIVE_PRICE_ENABLED=1` set **only on the server**, and confirmed access
for the existing CoinGecko key at `stream.coingecko.com`, the explorer offers an
explicit **Watch live · 30 seconds** action. It subscribes to the exact inspected
Solana mint through CoinGecko's OnchainSimpleTokenPrice channel. A same-origin POST
requires a recent matching report binding; no key, provider session ID or raw exception
enters the browser. The browser asset contains no direct provider WebSocket URL.
The flag is off by default. Enabling it on a public deployment is a separate operating
choice because real messages consume the existing API credit allowance.

Each window ends after 30 seconds, 20 matching updates or 80 total incoming frames,
whichever comes first. The bridge permits at most two concurrent watches and two starts
per minute **per server instance**. These are not global durable limits. Cancellation,
leaving the explorer and hidden tabs close the upstream connection; there is no
automatic reconnect loop. Missing, wrong-mint, stale, future and duplicate frames are
not invented prices. The UI displays provider and receipt timestamps, and it stops
marking an old observation fresh when either timestamp ages beyond 15 seconds.

The watch has its own normalized SHA-256 receipt and a recent-update strip. It never
rewrites the captured market report, OHLCV history, Jupiter reference price or memo.
Actual changing prices may briefly highlight; no interpolation or simulated ticks are
used. Numeric values use cyan, terminology lavender, and secondary labels slate;
statuses retain explicit text and their existing semantic colors.

CoinGecko documents token-price updates as fast as approximately one second for
active tokens, rather than a delivery guarantee. The December 14 local access and
browser tests received a matching update; the bounded window did not demonstrate a
continuous one-second stream. No millisecond price, whole-chain indexer, Helius plan,
AWS service or trade execution is claimed. See the
[official price-stream documentation](https://docs.coingecko.com/websocket/onchainsimpletokenprice).

Preset reliability: all five built-in mints have genuine, server-only market and candle captures. Upstream failures and shared limits may return these explicitly archived captures with original timestamps. Sparse historical candles remain sparse. Production market cache TTL is five minutes; cross-instance mint lookup uses a shared cache, and the fixed CoinGecko client uses capped backoff respecting Retry-After.
