# MintLens competition review and implementation priorities

Reviewed December 9, 2026, Asia/Tashkent. This is an implementation review, not a
prediction of placements or an audit certification of another team's software.

## What was checked

Nine public repositories were downloaded at the revisions recorded below. Their
READMEs and selected entry points, provider adapters, decision paths and delivery
files were read; this was not a line-by-line audit of every file. No competitor
dependencies were installed and no downloaded code was executed.
Five hosted interfaces were inspected in Chrome: WhaleMirror, LongTail Radar A,
TailScout, the cocvn157 SolGuard console, and TailScope. WhaleMirror completed its
default investigation and opened its receipts; TailScout opened a score breakdown;
SolGuard loaded its default evaluation; Radar A and TailScope populated their feeds.
These observations establish the tested interactions, not every feature or the
deployed server's exact source revision. Konekta's release page was also inspected;
its APK was not installed and no wallet was connected or transaction signed.

Individual Earn entry cards were not available in the public listing. The quoted
submission dates and accepted-entry status remain unverified. Repository dates are
not submission dates. The listing showed 313 submissions during the browser check;
that is a changing total and says nothing about the quality of those entries.

The official [AI Agents listing](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data)
judges usefulness, meaningful CoinGecko use, execution, Solana integration and clear
UX/demo presentation, with particular attention to reliable autonomous work and
grounded answers. It does not publish numerical judging weights. It confirms cash
for first through third ($3,000/$2,000/$1,250 USDC); fourth and fifth receive API
subscriptions. Trading is optional.

## What the inspected competitors actually implement

### WhaleMirror — YousufAziz1

[Repository](https://github.com/YousufAziz1/WhaleMirror) ·
[App](https://whale-mirror-rose.vercel.app)

Its strongest feature is a coherent wallet-to-result workflow: RPC holdings,
CoinGecko pricing, selected token-pool audits, a four-step trace, a verdict and a
receipt drawer. The default public investigation completed during this review.

The inspected [engine](https://github.com/YousufAziz1/WhaleMirror/blob/4b53cb7ac815c9cfa7a7b85ad0326ba2d071224a/src/lib/agentEngine.ts)
uses a fixed pipeline and heuristic score. Optional Gemini synthesis writes a short
brief after the decisions. It generates Jupiter navigation links; this path does
not request a live Jupiter execution quote or enforce the displayed slippage limit
inside a swap. Its [Action POST](https://github.com/YousufAziz1/WhaleMirror/blob/4b53cb7ac815c9cfa7a7b85ad0326ba2d071224a/src/app/api/actions/mirror/route.ts)
builds an unsigned Memo transaction using query-supplied wallet/token/score values;
it does not rerun the investigation or build a swap. A memo does not establish
enforced execution. The claimed chaptered YouTube video was not found in the
inspected README or live-page links; its existence remains unverified.

**Lesson for MintLens:** make the result, chosen checks and evidence equally easy
to inspect, while keeping checked observations separate from policy or inference.

### SolGuard MCP — two distinct repositories

[OnTechnologyCo](https://github.com/OnTechnologyCo/solguard-mcp) includes MCP tools,
RPC authority/account checks, a Jupiter quote adapter, evidence records and a
timer-driven new/trending-pool scout with SSE and optional webhook delivery.
Those paths exist in the inspected code. The [evidence archive](https://github.com/OnTechnologyCo/solguard-mcp/blob/a329e2b1b9d53e9f8d96d5605f0248737f81df50/src/evidence.js)
is an in-memory map, limited to 100 reports. Its Action returns an evaluation
message. We did not independently run this server or verify continuous uptime.

[cocvn157](https://github.com/cocvn157/solguard-mcp-agent) has a different design:
six MCP tools, seven policy checks, Token-2022 inspection, a hash-linked ledger,
red-team scenarios and a [public console](https://cocvn157.github.io/solguard-mcp-agent/).
The console populated a mainnet slot and default policy result during this review.
Its [AMM model](https://github.com/cocvn157/solguard-mcp-agent/blob/dcd8d0dbb8f9454417664461f08727816f534e84/src/engine/policyGate.ts)
explicitly assumes a 50/50 constant-product pool; its sizing output is a model,
not an independently demonstrated executable quote for every supported DEX type.
The CLI's cycle follows a prescribed sequence. Its README describes simulated or
devnet execution. The two repositories must not be combined into one competitor.

**Lesson:** receipts, MCP, RPC and guardrails are already present elsewhere.
MintLens needs a better demonstrated investigation outcome, not just these labels.

### TailScout — CrypJoHub

[Repository](https://github.com/CrypJoHub/tailscout) ·
[App](https://tailscout-tau.vercel.app)

The live feed and an expandable score breakdown worked. The repository includes
watchlists, price charts, on-demand checks, holder enrichment and wallet-cluster
analysis. Its [Ask parser](https://github.com/CrypJoHub/tailscout/blob/82225164ae9925d856eb3198e8534ae54ced1593/src/ask.js)
maps phrases to fixed filters; its explanation path uses templates. Its
[cluster module](https://github.com/CrypJoHub/tailscout/blob/82225164ae9925d856eb3198e8534ae54ced1593/src/clusters.js)
contains bounded mainnet RPC work and provider fallback, but that feature was not
live-tested here. The inspected feed uses trending/new/top-pool endpoints; no
Megafilter call was found in its source. This may differ from the initially
described TailScout submission.

**Lesson:** fast exploration, explanations and watchlists form strong existing
competition. A second token-scoring feed is a weak differentiation for MintLens.

### LongTail Radar A — adamlawcce-source

[Repository](https://github.com/adamlawcce-source/longtail-radar) ·
[App](https://longtail-radar-ashen.vercel.app)

The public dashboard loaded a 250-token scan and alert cards. Code covers market
anomalies, wallet holdings, network information and optional Groq-written alert
explanations. Its [agent module](https://github.com/adamlawcce-source/longtail-radar/blob/f9eb1a7a8f85cf055ea4dec2650b5052e9ca353f/lib/agent.js)
uses fixed anomaly rules; the model explains their results rather than choosing
new investigative tools. The inspected provider cache can serve an earlier
response after a failed refresh, while the alert route stamps the response with
the current generation time. Freshness and last successful retrieval therefore
need separate interpretation. Wallet behavior was not live-tested here.

**Lesson:** show source retrieval time, cache age and case generation time
separately. Make an actual AI follow-up choice visible in our demonstration.

### LongTail Radar B — emonizeryan

[Repository](https://github.com/emonizeryan/longtail-radar)

This is a small standard-library Python scan/watch CLI with pool ranking, risk
notes, Markdown/JSON reports and a bundled demo dataset. Its [live collector](https://github.com/emonizeryan/longtail-radar/blob/f5d7a3b63741b6d41a725487f09222a2afce7c3e/radar.py)
requires a key; the keyless demo uses the sample file. Its source uses CoinGecko
onchain endpoints and deterministic scoring. No separate mainnet RPC adapter or
Megafilter call was found in this revision. No hosted app was supplied for review.

**Lesson:** judge reproduction and meaningful output matter more than framework
size. Keep MintLens's live and recorded modes unmistakable.

### LongTail Radar C — ZhangHaozhi001, Trading track

[Repository](https://github.com/ZhangHaozhi001/longtail-radar)

This is a separate spot/perpetuals dashboard joining CoinGecko data to Drift account
reads, with funding, basis and tokenized-stock panels. The author explicitly
documents stale RPC captures and ticker-join limitations in the
[README](https://github.com/ZhangHaozhi001/longtail-radar/blob/7a4c775fdcc3466650b9b9c5d22c488ecbcc0904/README.md).
Its linked YouTube video was not watched in this review. This is a useful example
of disclosed data limitations and a concrete user task, not a verified direct
AI Agents prize rival. Actual Earn track assignment remains unverified.

### Konekta Mobile — leoohya, Seeker track

[Repository](https://github.com/leoohya/konekta-mobile) ·
[Release](https://github.com/leoohya/konekta-mobile/releases/tag/v0.2.0)

It implements a native React Native/Expo payment workflow with MWA, merchant
quotes, network handling and receipts. The provider parser and amount-handling
code were inspected, along with the Android CI workflow. Its release page exists
and describes the emulator/Fake Wallet evidence. The
[README limits](https://github.com/leoohya/konekta-mobile/blob/2d3c18e629123497b6d14e8738cdae6aa02d6360/README.md)
explicitly say it has not run on a physical Seeker and no real transactions were
sent during development. The initial physical-phone claim is unsupported by
that evidence. We did not install the APK or independently reproduce the CI run.

**Lesson:** a tightly defined, completed user workflow and inspectable delivery
evidence are valuable. A mobile app is unnecessary for our research task.

### TailScope — Shiroganeeygy

[Repository](https://github.com/Shiroganeeygy/tailscope) ·
[App](https://shiroganeeygy.github.io/tailscope/)

The public radar populated. Source includes scoring, comparison, charts,
watchlists, exports, caching and fixtures of real provider responses. It is a
static discovery/analytics product; no model-driven investigation loop was found
in the inspected files. README screenshot placeholders are still present. Track
and submission completion were not independently verified.

**Lesson:** plain JavaScript can deliver substantial utility. Broad visual polish
does not by itself demonstrate agent reasoning or incident investigation.

## Honest comparison with MintLens

| Dimension | Existing MintLens evidence | Gap to close |
| --- | --- | --- |
| Clear user task | Investigate an exact-mint liquidity claim and save a memo. | First visit should explain this task immediately. Demand/time saved remain unvalidated. |
| Data correctness | Identical-pool comparisons; changed sample membership tracked separately; checked fact IDs; missing values preserved. | Present these distinctions in one understandable result rather than scattering them through evidence. |
| AI work | Existing Codex host selected a relevant pool follow-up from real observations and closed a checked case. | Public explorer is deterministic; fresh public AI is not hosted. Native MCP activation in this chat remains unverified. |
| Incident evidence | Dated provider removal records, bounded pages, persistent review states and optional read-only RPC/decoded Pump checks. | The real historical RPC returned no transaction. Positive mainnet decoding remains unverified. Historical event time is separate from retrieval time. |
| Reliability | Existing offline budget/restart/identity/failure checks and saved investigation state. | A named end-to-end case suite should expose outcomes and limitations, beyond a test count. |
| Reviewer access | Public live explorer, dated AI cases and a complete source repository with an anonymously verified checkout. | Video-platform upload, required progress post and final submission are incomplete. |

Evidence ledgers, RPC checks, scores, charts, MCP and watchlists cannot credibly be
advertised as exclusive features. The workflow below appears less covered in the
inspected paths; that is proposed positioning, not proof of market uniqueness:

**A Solana community or research operator receives a liquidity alarm. MintLens
checks which pools are comparable, chooses the next useful investigation, and
produces a cited memo explaining the supported finding and the remaining unknown.**

Do not turn a lower USD reserve into a withdrawal claim. Do not call a referenced
transaction an independently decoded removal. A completed case can still have an
unresolved cause. Local incident resolution means a human completed review, not
that market liquidity recovered.

## Implementation order and completion gates

These are targets, not claims that the work is complete. Keep zero new spending,
no signing and no new paid model/API dependency. Preserve already working paths.

| Order / target | Work | Concrete completion gate |
| --- | --- | --- |
| 1 — Dec 9 target | Publish reviewed source with directories intact, then verify README reproduction. | Complete 120-file source published; anonymous checkout matched the reviewed implementation commit. Clean-source doctor and a fresh keyless case are separately recorded. See SUBMISSION.md for delivery status. |
| 2 — Dec 10 | Make the local question-to-memo workflow the primary product story. | A reviewer enters one goal, hands it to the existing client, sees the same case ID progress, an evidence-dependent tool choice, stopping reason and cited result. Clearly label public explorer, recorded cases and local AI prerequisites. Do not claim hosted inference. |
| 3 — Dec 11 | Add a bounded read-only chain cross-check for a selected event, if supported. | Record exact signature, transaction success/failure, slot, relevant program/account relationships, retrieval time and response fingerprint. Only claim decoded removal when supported venue semantics are actually decoded. Missing/pruned/RPC-failed data remains unknown. Charge all new attempts to the shared investigation read/time budget. |
| 4 — Dec 12 | Build an inspectable case evaluation covering real data and adversarial fixtures. | Cases distinguish sample replacement, same-pool USD change, supported event, unavailable history, wrong mint/pool, stale data, exhausted budget and restart. Record expected versus actual finding, sources, mode, reads and failure. Real cases and synthetic tests remain separate. Fix failures rather than inflating a pass count. |
| 5 — Dec 13 | Complete the incident result interface and reviewer rehearsal. | One view shows the question, supported outcome, compared interval/pools, next-check reason, evidence, coverage gaps and export. Rehearse keyboard/mobile and fresh-client operation. No unmeasured claim of time saved. |
| 6 — Dec 14 | Record and publish a <=3-minute platform video; finish the entry package. | Show one goal changing the next query, one prevented false conclusion and one honest stop. Link public repo/app/video and exact requirements. Progress post requires the owner's explicit posting instruction. Submission must be verified by its actual receipt. |
| Dec 15 | Reserve for delivery failures and corrections. | Hard cutoff: Dec 15, 23:59 UTC / Dec 16, 04:59 Tashkent. Do not consume this buffer with optional features. |

Timebox chain integration to one working supported venue before adding another.
If it cannot be verified within that gate, preserve the explicit provider-only
finding and finish the reliable workflow and delivery. Never simulate success.

The case evaluation should measure completed tasks, unsupported claims and unknown
handling. Where a manual baseline is run, keep the same mint, interval and evidence
access. No head-to-head superiority result is claimed here: competitors were not
run through that shared case suite. Formal user studies remain deferred.

The main competitive risk is demonstrating a polished explorer while judges are
looking for a dependable agent. Closing that gap and making the source runnable
come before additional charts, wallets, Blinks, trading or more chains.

## Reviewed revisions

| Local audit name | Source revision |
| --- | --- |
| WhaleMirror | `4b53cb7ac815c9cfa7a7b85ad0326ba2d071224a` |
| SolGuard / OnTechnologyCo | `a329e2b1b9d53e9f8d96d5605f0248737f81df50` |
| SolGuard / cocvn157 | `dcd8d0dbb8f9454417664461f08727816f534e84` |
| TailScout / CrypJoHub | `82225164ae9925d856eb3198e8534ae54ced1593` |
| LongTail Radar A | `f9eb1a7a8f85cf055ea4dec2650b5052e9ca353f` |
| LongTail Radar B | `f5d7a3b63741b6d41a725487f09222a2afce7c3e` |
| LongTail Radar C / Trading | `7a4c775fdcc3466650b9b9c5d22c488ecbcc0904` |
| Konekta Mobile | `2d3c18e629123497b6d14e8738cdae6aa02d6360` |
| TailScope | `35714cfe2843b7526af1069bb51bc3146dbd3baf` |

Private read-only checkouts are ignored under `.local/competition/`. They are not
MintLens source, dependencies or submission assets. No competitor code was copied
into the product. The review itself does not change or deploy the application.
The [machine-readable review record](../evidence/capabilities/competition-review-2026-12-09.json)
records source revisions, inspected files and the scope of browser checks.
