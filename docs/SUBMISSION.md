# MintLens submission package

Updated December 15, 2026. This is preparation material, not confirmation of an
accepted entry. The Earn form has not been submitted.

**Title:** MintLens — evidence-grounded Solana liquidity investigations

**Short description:** A bounded AI investigation workflow for Solana liquidity
claims, with a live token explorer, source-backed price history, indicative swap
quotes and attributed forensic evidence.

## Problem and intended user

Solana researchers and community operators need to distinguish reported pool
balances, changing samples, migration evidence and unsupported explanations. MintLens
keeps exact mint/pool identities and source receipts attached to its findings. We have
not measured user time savings or established product demand through a formal study.

## What the AI actually does

An existing Codex or compatible AI client reads the goal and tool results, chooses
relevant follow-ups, records its reasons, selects validated fact IDs and closes a cited
memo. MintLens supplies tools, persistence, identity checks and the six-read/fifteen-
minute investigation budget. A local browser question is handed to that client through
the CLI or MCP. The demonstrated route uses Codex with the CLI; stdio MCP discovery
passes, but native MintLens tool activation in this build chat has not been verified.

The public explorer performs deterministic, server-proxied research reads. It does
not run a hosted language model or promise unattended monitoring. The Investigations → Recorded cases
view contains explicitly dated, read-only recordings of actual agent runs.

## Data and Solana integration

CoinGecko is central: token information, market data, exact pool samples, selected-pool
verification, hourly OHLCV and supported liquidity-event observations provide the
research evidence. The explorer also shows read-only Jupiter V2 route quotes, public
Solana RPC authorities, RugCheck reports and neutral DEX Screener promotion context.
All quote sizes use captured input-token USD prices and explicit decimals. Quote
impact, execution-versus-spot differences and fees are separate.

Solana integration includes mint/pool identity checks, confirmed mint-account reads,
pinned Pump.fun migrate/migrate_v2 decoders and a scoped Raydium AMM v4 pool-account
check. Positive mainnet migration receipts were captured on December 10; these are
dated evidence, not guarantees that a public RPC can retrieve the same transaction
today. Missing RPC history remains missing. No wallet, deposit, signing or swap
execution is required.

RugCheck LP percentages remain provider-reported, per matching pool. Burn percentage
and creator ownership percentage are not inferred. Holder accounts can include pool
vaults. Risk flags are attributed provider findings, not MintLens safety verdicts.

## New work during the hackathon

Work began December 6, 2026: research tools, persistent sessions, browser question
queue, host-AI follow-ups, event evidence, incident review state, dated walkthroughs,
transaction decoders, public server proxy, cache fallback, candle charts, progressive
quote ladder, forensic panels and secret-scanned public source were built during the
hackathon. The tool and UI implementation is original project work, not a reskinned
Builder Kit recipe.

## Delivery checklist

| Item | Current status |
| --- | --- |
| Participant | Earn profile @jeffrey-loyal-25 |
| Public source | https://github.com/javohiryusujanov-max/mintlens — current source; updated submission media is still in progress |
| Public app | https://mintlens-solana-research.redlatte4.chatgpt.site/#explorer |
| Setup | Node 24+, npm ci, npm test, npm run doctor, npm run dev; blank .env.example included |
| Latest verified checks | 170 offline tests passed; public app and GitHub source matched; configured-secret scan clean. Provider coverage remains explicitly source- and capture-specific. |
| Screenshots | Four reviewed December 15 captures are in docs/ui-dec15 |
| Video | Reviewed 2:45 actual-agent recording with burned-in captions and SRT: docs/mintlens-agent-demo-dec15.mp4 |
| Video-platform URL | YouTube/Loom/X upload pending |
| Progress post | Draft below; not posted |
| Final Earn form | Signed-in inspection and submission pending |

## New demo requirements

Keep the edited video under three minutes. Show a real question, the actual host-AI
pickup, a follow-up chosen after inspecting returned evidence, and the final cited
memo with uncertainty. Show current explorer charts briefly as supporting tools.
Retain the recording date, source times and CoinGecko attribution. Do not simulate
agent typing, invented progress, a successful RPC result or a predetermined verdict.
Editing may remove waits; any time compression and recorded footage must be labeled.
Record the actual case ID, provider-read count and final finding after the run.

## Upload copy

**Title:** MintLens — an actual AI investigation with CoinGecko and Solana evidence

**Description draft:** MintLens gives an existing AI client bounded research tools.
This recording shows the client inspecting real Solana evidence, choosing a useful
follow-up and closing a source-cited memo. The public explorer adds CoinGecko candles,
indicative Jupiter routes, RPC authorities and attributed RugCheck findings. It does
not run hosted inference, trade or establish token safety. Source capture times and
missing coverage are preserved. Recording date, case ID and final duration will be
added after the new clip is verified.

App: https://mintlens-solana-research.redlatte4.chatgpt.site/#explorer
Source: https://github.com/javohiryusujanov-max/mintlens
Data: https://www.coingecko.com/en/api

## Progress-post draft — not posted

MintLens: a bounded AI workflow for Solana liquidity investigations. Real CoinGecko
evidence, AI-selected follow-ups and cited findings; live charts and forensic context.
https://mintlens-solana-research.redlatte4.chatgpt.site/#explorer
@coingecko_api @superteam

## Remaining delivery actions

1. Upload the reviewed 2:45 actual-agent video to YouTube, Loom or X and verify anonymous playback.
2. Publish the reviewed X progress post with the required tags when explicitly authorized.
3. Inspect the signed-in Earn form, reconcile every field, review the links and submit
   the single AI Agents entry when authorized.

Submission cutoff: December 15, 2026, 23:59 UTC; December 16, 04:59 in Uzbekistan.

### Current migration and provider behavior

The migration preset checks a real Pump.fun `migrate_v2` operation at 11:46:25 UTC,
December 13, with a genuine finalized RPC receipt captured at 18:48:24.690 UTC that
day. The backend checks its SHA-256 and reruns the pinned decoder against the exact
mint, signature and PumpSwap destination. The label is **Cached finalized receipt**;
its timestamp is not rewritten as a new live reading. CoinGecko pool corroboration is
reported separately. **Recheck live RPC** makes a fresh bounded request. Missing RPC
history stays unavailable; contradictory returned evidence suppresses a verified
verdict. Other mints need their own matching transaction evidence.

Keyless RugCheck is server-proxied, with a five-minute cache and bounded exponential
cooldown honoring Retry-After. Optional missing sections remain absent. LP locking,
separate burn percentages, holder accounts and creator ownership are not interchangeable.
Public requests never expose server API keys.

### Current interface and delivery scope

The report opens with established and unresolved evidence plus a next useful check.
The complete brief, provider receipts and plain-language terms remain accessible.
**Investigations → Recorded cases** opens original recorded questions, decisions, evidence and
memos. New AI work remains client-hosted; the public explorer is rules-based.
**Copy live report link** retains the exact mint and selected pool but requests current
evidence on open; **Export snapshot** preserves the dated captured content. A shared
pool absent from the returned sample is not replaced by another chart.

Current screenshots and the reviewed actual-agent video are complete. The video includes
a labeled current-navigation insert and original dated footage. Video-platform upload
is still pending. No X post or final Earn submission is claimed.
