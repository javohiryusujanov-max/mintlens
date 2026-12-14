# Long Tail AI Agents requirements audit

Full audit December 6; delivery status reconciled December 14, 2026. A working local
host-AI investigation workflow and public server-proxied research explorer are built
and published. Documentation/media refresh and final submission remain pending.
This audit supersedes the earlier Steve Capital challenge requirements.

The full listing, its expanded content, the comment and reply, and all seven hackathon FAQ answers were inspected. All four pages of the API access application, starter guide, reference agent, attribution guide, country restrictions, and relevant platform/API terms were also checked. The signed-in project submission form is still unverified because Submit Now opens authentication.

## Dates and registration

| Item | Confirmed detail |
| --- | --- |
| Build period | December 1–15, 2026 |
| Submission deadline | December 15, 23:59 UTC; December 16, 04:59 in Asia/Tashkent |
| Complimentary API registration | By December 12, 23:59 UTC; December 13, 04:59 in Asia/Tashkent |
| Complimentary access ends | December 31, 2026 |

The API application is a separate registration, not the project submission. Its first page requests name, email, Earn profile and residence; X and GitHub profiles are optional. Page two optionally requests track(s) and a project plan of at most 350 characters. Page three requires agreement to project-only key use, no sharing/resale or rate-limit abuse, truthful eligibility details, and email consent including CoinGecko marketing. Page four confirms registration. [Access form](https://tally.so/r/4arjxO).

Registration was submitted successfully on December 6 using the verified Earn profile `https://superteam.fun/earn/t/jeffrey-loyal-25`, with explicit user approval for the delivery email, access terms and marketing consent. The page confirmed registration, and the key arrived from CoinGecko. Authenticated `/ping`, `/key` and a real Solana token-data request all passed. The API reports 500 requests/minute and 500,000 monthly credits. Its plan label is `Other`, while the issuance email describes complimentary Analyst access through December 31. Feature-specific entitlements still require checks. The key is stored in an ignored local `.env` with file permissions 0600; receipts and verification are private under `.local/`.

Join Earn before claiming the key, because the application uses the Earn profile to match participation. The complimentary key uses the Pro API base URL and header. Keep it server-side and outside version control. [Builder start guide](https://faint-thicket-5vqq.here.now/start/index.html).

## Entry and delivery checklist

| Requirement | Evidence we will prepare |
| --- | --- |
| New work during the build period | Dated development history; identify a separate new feature if extending an older project |
| One project in one track | A single AI Agents entry for this project |
| Human participant | A real person owns the entry and receives any reward; individuals and teams can participate |
| Meaningful CoinGecko use | Explain which decisions need each API result and show actual successful calls |
| Solana use | Read real Solana token/pool data; wallet funding is outside our scope |
| Runnable product | A clean setup process that a reviewer can reproduce |
| Project link | Working app/demo, or the repository for a headless agent |
| Public source | Public GitHub repository |
| Video | Link-accessible demonstration of no more than three minutes |
| README | Setup, an .env.example, CoinGecko usage and Solana usage; identify new work |
| Screenshots | Two to four screenshots or GIFs |
| Public progress | X post tagging @coingecko_api and @superteam |
| Data attribution | Linked provider credit beside displayed data |

New work, human ownership and track rules are confirmed in the [hackathon FAQ](https://superteam.fun/earn/hackathon/long-tail). Runnable setup, API/Solana usage, documentation, demo and progress expectations appear in the [start guide](https://faint-thicket-5vqq.here.now/start/index.html). Public source and screenshot counts are specified in the [track listing](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data).

## Judging and exclusions

Judges assess usefulness, data integration, execution, Solana relevance and presentation. This track emphasizes reliable autonomy and evidence-grounded answers. No scoring percentages are published.

Concept-only entries, cosmetic recipe changes, superficial API use, leaked keys, invented results and duplicate track entries are excluded. The suggested diligence, movement explanation, treasury, pool scouting and quote-checking ideas are examples. Research agents need not trade. [Track rules](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data).

Our interpretation: an attractive interface and a fixed report do not establish the autonomous behavior we need to demonstrate. The demonstration should show the agent choosing a follow-up, handling missing evidence and completing a useful task.

## Prize details

| Place | USDC | Additional API subscription |
| --- | --- | --- |
| First | 3,000 | One year Lite, stated value $5,988 |
| Second | 2,000 | One year Lite, stated value $5,988 |
| Third | 1,250 | One year Lite, stated value $5,988 |
| Fourth and fifth | None | One year Analyst each, stated value $1,548 |

The $27,310 headline mixes cash and subscriptions. Plans cannot be converted to cash, transferred, paused, extended or rolled over. Winners provide an account email privately within 14 days of the December 22 announcement. Plans are applied by January 15, 2027, with the twelve months starting that day. Paying customers need a new account for the plan. Terms apply, and places may remain unawarded. [Prize terms](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data).

## Eligibility and service conditions

Global participation still has regional restrictions. Verify actual residence against the [country list](https://support.coingecko.com/articles/1193865412-excluded-countries-list); a timezone does not establish residence.

Earn's terms require legal capacity, with parental consent provisions for ages 14–17; users below 14 cannot participate. Sanctions and local-law restrictions also apply. Reward recipients are responsible for applicable taxes. [Earn terms](https://superteam.fun/earn/terms-of-use.pdf).

Complimentary API access includes REST and WebSocket, but excludes webhooks. The access key is for the participant's project. Respect its limits, keep it private, and do not redistribute API access. The listing states 500,000 calls and 500 requests per minute. [Access registration](https://tally.so/r/4arjxO), [API terms](https://www.coingecko.com/en/api_terms), [access limits](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data).

For webhook access or API issues, use the published support route; contest questions have a separate builders group. No message has been sent. [Contact routes](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data).

## Technical hints that affect the blueprint

**The data key is separate from an AI model.** The reference agent offers a model-provider key for live tool use. Complimentary market data does not itself provide model inference. Our zero-deposit constraint must cover both data and the selected AI execution path. [Reference agent](https://faint-thicket-5vqq.here.now/recipes/market-agent/).

**A coding assistant is different from the running product.** AI may help us write code, but we still need to demonstrate the research agent's own workflow. For a client-hosted design, the AI client, tools and reasoning steps must be reproducible. For a standalone design, its actual reasoning runtime must work without an undisclosed paid dependency. This is an implementation acceptance criterion.

**There are several integration paths.** The free MCP server needs no API key but has shared limits; the authenticated server provides plan-dependent access. MCP discovery alone proves neither a successful data query nor complete coverage. Test the exact SDK methods and responses before choosing features. [MCP documentation](https://docs.coingecko.com/ai-integration/mcp-server), [SDK guidance](https://faint-thicket-5vqq.here.now/start/index.html).

**Solana mint identity matters.** Use an exact mint, resolve ambiguous symbols, and verify pool relationships. Do not combine pools from unrelated tokens. Solana's onchain API network identifier is `solana`. [Onchain setup](https://faint-thicket-5vqq.here.now/start/index.html).

**Liquidity-event coverage is narrower than Solana as a whole.** The event endpoint currently documents PumpSwap and Meteora DAMM v2 only. Unsupported venues return an error, while a supported pool with no events can return an empty success. Verify actual access-tier entitlement before promising withdrawal evidence. A change in USD liquidity alone cannot establish a withdrawal. [Liquidity-event documentation](https://docs.coingecko.com/reference/pool-liquidity-events-contract-address).

**Reported fields have limits.** Pool queries return a sample with pagination. Verified market cap can be null and must not silently become FDV. Holder distribution includes exchange and treasury wallets; metadata can be unvetted. These facts change how useful conclusions should be phrased. [Pool data notes](https://docs.coingecko.com/reference/top-pools-contract-address), [token information notes](https://docs.coingecko.com/reference/token-info-contract-address).

**Recorded and live demonstrations are different.** The reference replay uses captured real responses. We must label capture times and clearly identify replay, synthetic tests and live results. [Reference replay](https://faint-thicket-5vqq.here.now/recipes/market-agent/).

**The introductory examples demonstrate API structure.** Their advertised purpose and actual endpoint still need checking: the start guide's curl example uses onchain pricing, while its SDK snippets request the listed SOL coin price. They are different evidence paths. [Examples](https://faint-thicket-5vqq.here.now/start/index.html).

**Credit must identify the actual provider.** Use a linked attribution near the data, official logo assets if used, and no suggestion that CoinGecko endorses our product. [Attribution guide](https://brand.coingecko.com/resources/attribution-guide).

**Persistence needs a data policy.** API terms address caching refresh, storage protection, deletion and redistribution, and public products need suitable user/privacy terms. Do not assume that publishing entire provider payload collections is permitted. [API terms, sections 4, 6 and 7](https://www.coingecko.com/en/api_terms).

**The post-contest path must be honest.** Free Analyst access expires. The product needs a demonstrated free operating mode with disclosed coverage, or an explicit service-cost decision; automatic paid upgrades would violate our project constraint. [Access duration](https://tally.so/r/4arjxO).

## Product decisions and technical gaps

Formal interviews, user observation and a 50% speed improvement are our optional validation methods, not sponsor requirements. The user has directed implementation to proceed first, with those activities deferred.

1. Establish the target user, the recurring task and the current manual workflow. Treat demand as a hypothesis until real users validate it.
2. Compare that workflow with existing tools. Define the improvement as a measurable outcome, such as investigation time or fewer repeated alerts.
3. Core token/pool reads and authenticated liquidity-event reads are verified. Event
queries succeeded for both documented venues, PumpSwap and Meteora DAMM v2. The new
workflow preserves dates, explicit page coverage, exact token pairs and local incident
deduplication. Transaction links are provider references, not independent onchain
verification. Additional endpoint features still require their own access checks.
4. The selected on-demand AI runtime is the existing Codex client driving project tools through local commands. A live investigation demonstrated evidence-based pool selection, a follow-up and a cited conclusion with explicit uncertainty. MCP prompt/tools also pass protocol checks, but native tool exposure in the current chat remains unverified. Continuous operation and separate hosted inference are not part of this demonstrated mode.
   The local interface now queues questions without spending reads, shares saved cases
   with CLI/MCP, and renders evidence, decisions, memos and incident reviews. A question
   created in the browser completed through the existing Codex client and appeared as
   a cited memo. This is a host-client handoff, not browser-hosted inference.
5. Define live, replay and failure tests before promising reliability. Include missing/stale data, ambiguous mints, provider throttling and restart behavior.
6. Inspect the final project submission form after sign-in and confirm whether it adds fields beyond the published package. The separate API application, key delivery and basic authenticated verification are complete.

No project direction is considered validated solely because it fits one of the suggested ideas. The next blueprint should explain which person benefits, what decision becomes easier, why the existing workflow is inadequate, and what evidence would make us change or reject the idea.


## Interface expectations, rechecked December 8

The track does not prescribe a layout, theme, framework, chart or chat interface. A
headless agent can submit a repository. The stated presentation bar is clear UX and a
clear three-minute story. Our design choice is question → evidence collection and AI
selection reasons → cited finding and uncertainty → saved cases/reviews. A public
live token/pool explorer supports the research task, but deterministic market checks
are not a substitute for showing the AI selecting follow-ups and finishing a task.
The revised UI moves setup into Settings & help and keeps dated replay distinct from
live lookups. The original live agent workflow remains client-hosted.


## December 12 delivery reconciliation

The public application and GitHub release 8edc793 include CoinGecko history, progressive
Jupiter quotes, public RPC mint/freeze checks and attributed RugCheck evidence. All
123 offline checks passed. The configured secret was absent from the reviewed source,
compiled Worker and reachable Git history. Positive mainnet migrate and migrate_v2
receipts and a completed host-AI migration investigation were captured on December 10;
this supersedes older notes saying no positive mainnet demonstration existed. Their
dates and current RPC limitations remain explicit.

The remaining delivery work is current screenshots, an under-three-minute video on
YouTube/Loom/X showing actual agent decisions, the tagged X progress post, and signed-
in inspection/submission of the Earn form. The older video exists but does not show
the current build. The public explorer is not hosted AI inference; that distinction
must remain clear in the submission. Rust, Helius, trading and a new model API are not
track requirements. See docs/SUBMISSION.md for the current package status.


## December 14 current delivery status

The public app and repository are synchronized at the reviewed release, with 157
offline tests passing and no configured secret found in reviewed source, the compiled
Worker or reachable history. Exact mint/pool links, the compact evidence overview and
prominent original recorded AI investigations are available. The current clarity pass
adds plain-language terms and makes migration-source wording conditional on a verified
transaction for the inspected mint. Provider endpoints, calculations and decoders are
unchanged. The migration preset uses a genuine finalized RPC receipt, hash-checked and
decoded again server-side, labeled with its original December 13 capture timestamp.
A current RPC recheck is separate.

Current screenshots, the new actual-agent video and its YouTube/Loom/X link, tagged X
progress post and signed-in Earn entry remain unfinished. Existing screenshots and the
152-second captioned MP4 depict an earlier interface; their presence does not establish
completion of the refreshed submission package. See docs/SUBMISSION.md for the live
checklist. No user study, measured time savings or guaranteed prize is claimed.
