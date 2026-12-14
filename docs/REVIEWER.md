# Public explorer and agent review

The public workspace now has a working **Token explorer**: enter a Solana mint, filter
and sort returned pools, check a selected pool and inspect Sources. These explicit
lookups use a same-origin server proxy and deterministic checks, not hosted AI inference.
The server uses the privately configured complimentary CoinGecko key, or the fixed
keyless GeckoTerminal transport when no key is configured. The browser receives no key.
The **Investigations** and **Incident inbox** views contain dated, read-only agent runs.
For a new AI question, use the local workspace workflow below.

The explorer's **Agent investigations** entry and **Open recorded investigation** action
make the original AI workflow directly accessible. A case shows its original question,
recorded follow-up choices, source evidence and cited memo; these are not new model runs.
The compact **At a glance** report keeps an established observation and an unresolved
check visible, with the full brief available under **All observations & limits**.

Use **Copy live report link** to share the exact mint and selected pool. Opening this
link requests current evidence under the existing cache rules. It is different from
**Export snapshot**, which preserves the dated capture. A shared pool absent from the
current sample produces an explicit notice and no substituted chart. Recorded cases
have a separate **Copy investigation link** action. Local-only case links require the
same local workspace; they do not publish private investigations.

The explorer also fetches a confirmed mint account from PublicNode Solana RPC and
promotion-order context from DEX Screener. **Migration Evidence** and **DEX Screener
Context** are available in the forensic cards and expandable verification tools, with
source receipts. The promotion panel separates approved order counts from current
boost snapshots; the payer remains unknown. An
optional ten-second PumpPortal window can save matching reports, and a selected
signature can be checked through the pinned Pump.fun-to-PumpSwap RPC decoder.
No report does not establish a rug or rule out earlier migration. The explorer provides
a **Migration example** preset and historical-reference form, with a real mainnet
finalized receipt captured December 13 at slot 480996131. The server checks its hash and
decodes it again for the exact mint and destination. The UI labels it **Cached finalized
receipt** with the original capture time; **Recheck live RPC** is a separate fresh
availability check. Current boost snapshots and Raydium AMM v4 pool
account checks are available separately; neither promises complete historical coverage
or proof of a Raydium migration's origin. These public checks use their own bounded request budget;
they are separate from the host AI's six-request investigation workflow.

The public explorer also includes CoinGecko hourly candles and volume for a selected
pool, progressively loaded Jupiter V2 route quotes and server-side RugCheck reports.
Quote prices are indicative; fees and execution-versus-spot differences are separate.
RugCheck LP percentages are per matching pool, and holder-account concentration can
include vaults. Missing coverage, unknown burn percentage and provider attribution
remain visible. The latest verified December 14 release passed 157 offline tests, with
all three public preset lookups checked. Provider success is specific to each recorded
attempt; availability is not guaranteed. See README for caching and provider budgets.

# Run and inspect MintLens

Use Node.js 24 or newer and run `npm ci` from the repository root. No wallet or
deposit is required.
The live agent uses your existing Codex or compatible AI client, subject to that
client's availability and usage limits. The repository bundles no model inference.

## Inspect the dated walkthrough first

```sh
npm run demo
```

Open the printed local URL. The first page offers three curated examples from real
Codex investigations: a changing USDC pool sample, a historical PumpSwap removal and
a December 9 transaction check whose RPC returned no historical transaction.
Open a memo, select a source reference, inspect the AI decisions, then open the inbox.
The examples retain original capture dates, budgets, selected observations and source
references. Only checked pools and selected figures are included; other sample entries
are explicitly omitted. This is a read-only recording, with no provider or model calls.
Its displayed figures are not current market data. Incident review controls are absent.

`npm run build:demo` produces the static walkthrough under `dist/`. That directory
contains browser assets, a small curated recording and three memos. It contains no local
server, private configuration, raw provider response archive or model credential.

## Check local setup without making provider requests

```sh
npm run doctor
npm test
```

Doctor checks Node support, backend selection, local key-file permissions when present,
and actual stdio MCP discovery. It prints the Node command and absolute MCP script path
for this checkout. It does not test provider authentication, activate tools in a client,
or count as an AI investigation. The test suite uses explicit synthetic fixtures.

## Run a new question

```sh
npm run dev
```

Open the printed URL, select an example mint or paste an exact Solana mint, and enter
a focused question. Creating a question spends no reads and starts no timer. Open the
case and copy its Codex prompt into the AI client working in this repository.

The prompt picks up the same case through `start_queued_investigation` or the included
CLI. The host AI reads the returned observations, selects a relevant pool follow-up,
and closes with available fact IDs and a supported finding. The browser shows the saved
progress and memo. It refreshes local state; it does not run an unattended model.

For a headless path, ask the host AI:

> Read AGENTS.md. Investigate the wrapped SOL mint
> So11111111111111111111111111111111111111112 using the MintLens tools or CLI.
> Choose a useful pool follow-up from the actual returned evidence, explain why,
> then close a cited memo. Say what a first snapshot cannot establish. Obey the
> six-read/fifteen-minute budget and use insufficient_evidence if needed.

Do not reproduce the recording's numbers as today's result. Fresh responses can differ.
The clean-copy proof in `evidence/capabilities/clean-reviewer-workflow.json` records a
successful new run without a private key, earlier baseline or saved investigation.
The same existing Codex session supplied its reasoning through CLI commands in that copy.

## Connect MCP when supported

From the checkout directory:

```sh
codex mcp add mintlens -- node "$PWD/scripts/mcp.mjs"
```

Reconnect and verify the fifteen tools appear. Registration or doctor success alone
does not verify native client activation. The local CLI remains available as documented
in README. A client may use `list_investigations` and `start_queued_investigation` for UI
questions, or `investigate_solana_liquidity` for a new investigation.

## Access and failure behavior

| Situation | Expected behavior |
| --- | --- |
| No private key | Keyless MCP snapshot research; shared limits. No configured event reader. |
| Authenticated data configured | Private header authentication to the fixed official Pro host; documented event venues still apply. |
| No earlier baseline | A snapshot can be reviewed, but cannot establish a temporal change. |
| Unsupported event venue/access | Unknown coverage, never a zero-removal claim. |
| Partial event pagination | Counts describe validated returned records; unseen events remain possible. |
| Budget or time ends | Further queries stop. Saved-state reads and an honest final memo remain available. |
| Repeated queue pickup/follow-up | Saved work is reused, including after restart; no repeated initial batch. |
| Provider unavailable | Explicit unavailable evidence; close insufficient_evidence rather than invent values. |
| RPC returns no transaction | Missing history remains unknown; no decoded-operation fact or absence claim. |
| Migration window has no matching reports | Only the acknowledged prospective window is described; earlier migrations remain possible. |
| Promotion orders returned | Neutral provider context, with no payer, organic-demand or fraud conclusion. |
| Native MCP tools absent | Reconnect/verify the client or use the documented CLI route. |

Close the local server with Ctrl+C. API access checks are separate explicit live
commands. Private responses, keys and local reports stay outside version control.

The optional transaction, migration and promotion checks share the six-request budget;
they are selected for the question, not called automatically. See [source scope and
commands](SOURCES.md). A positive mainnet migration is now documented in the dated
receipt linked there. Synthetic decoder fixtures remain separate from that real proof.
