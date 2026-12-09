# MintLens implementation blueprint

Prepared December 6, 2026. Active challenge: [Long Tail: AI Agents with CoinGecko Data](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data).

Participant: **[@jeffrey-loyal-25](https://superteam.fun/earn/t/jeffrey-loyal-25)**, verified as the user's Earn profile. GitHub: `javohiryusujanov-max`. The user's X handle remains unverified; these are separate identities.

This is the implementation map. The [requirements audit](REQUIREMENTS.md) records the full contest rules, prizes, eligibility, links and remaining form gaps. The local investigation interface and host-client agent now run, and the public workspace is published. Public source, the video-platform upload, the progress post and an accepted submission remain pending.

Execution update, December 6: the user directed us to build step by step first. Formal user observation, measured user studies and portfolio material are deferred and optional; they are not sponsor submission requirements or prerequisites for continuing implementation. We will verify each implemented capability with real data and functional checks, and reserve stronger usefulness claims for supporting evidence.

## December 9 competition review and remaining work

The [source-backed competition review](docs/COMPETITION.md) now covers nine
repositories and five public interfaces. Other projects already implement evidence
receipts, MCP tools, deterministic risk rules, RPC checks and watchlists. These are
not exclusive MintLens features. The proposed position is a complete liquidity-claim
investigation with comparable pools, evidence-dependent AI follow-ups, explicit
coverage and a useful incident memo. No superiority or prize outcome is established.

Remaining order: publish the complete reviewed source; make the real local AI handoff
easy to reproduce; evaluate named real and synthetic cases separately; finish the
platform video and submission. Version 0.7 implements bounded transaction checks,
Pump instruction decoders, prospective migration observation and promotion context.
The real historical RPC returned no transaction; positive mainnet decoding remains
unverified. See [source scope and evidence](docs/SOURCES.md). The public explorer still does not host
fresh AI reasoning. Keep the zero-spend constraint and the December 14 submission
target, with December 15 reserved for corrections.

Chrome's normal native file picker successfully staged the reviewed README. Full
source publication remains pending; extension security settings were not changed.

## Outcome and budget

Build a runnable, evidence-grounded Solana research agent that completes one useful investigation, handles uncertainty, and can be reproduced by a reviewer. Establish usefulness with observed tasks and real feedback before calling the product validated.

The budget constraint is **zero new spending**: no qualifying deposit, purchased credits, funded wallet, paid model requirement, or automatic subscription upgrade. Existing Codex access may provide the AI client, subject to its own availability and limits. CoinGecko's complimentary API access supplies data, not AI inference. Every dependency must have a documented operating cost and expiry.

## Proposed problem to validate

**Target user hypothesis:** a Solana community or research operator responsible for checking a small watchlist when someone reports a suspicious liquidity change.

**Their task:** establish which pool changed, compare equivalent observations, investigate available supporting events, and write a short explanation colleagues can verify. Today this may involve manually moving between token pages, pool charts and transaction records. We must observe the actual workflow rather than assume this pain exists.

**Working product:** MintLens takes an exact Solana mint and an investigation goal. It resolves relevant pools, checks comparable evidence, chooses useful follow-up queries and returns an incident memo: observations, supported explanation, unresolved questions and source links. A bounded watch session can retain baselines and surface changes if the chosen runtime supports it.

Example task: “A watched pool's reported USD liquidity fell. What changed, over which interval, and is there evidence of a withdrawal?” This example contains no invented market results. The agent may conclude that the cause remains unresolved.

The proposed difference is **less investigation work and fewer unsupported incident claims**, measured against the user's existing tools. Liquidity monitoring itself is established: [Birdeye's guide](https://birdeye.so/data-api/blog/detail/solana-liquidity-monitoring-birdeye-data) already describes pool resolution, liquidity history and security follow-up. Compare with the user's actual DEX Screener, Birdeye and other research workflow; add RugCheck only if they use it. Do not claim competitors lack a capability without checking it.

Keep the first release small: one user role, one investigation job, Solana only, three to five watched mints, one change type, one report format. Holder analysis, trading, treasury execution, multi-chain coverage and messaging integrations do not belong in this first scope.

## Work order

```mermaid
flowchart TD
    A[1. Connect and verify AI tools] --> D[4. Prove live data coverage]
    B[2. Confirm Earn identity and request free API access] --> D[4. Prove live data coverage]
    C[3. Optional problem validation, deferred] -.-> I[9. Test the completed workflow]
    D --> E[5. Prove the AI execution path and cost]
    E --> F[6. Freeze the smallest useful specification]
    F --> G[7. Build one complete investigation]
    G --> H[8. Add persistence and failure recovery]
    H --> I
    I --> J[10. Package source, demo and evidence]
    J --> K[11. Submit and verify receipt]
    K --> L[12. Verify operation after free access expires]
    D -->|Required evidence unavailable| D1[Narrow claims or revise scope]
    I -->|Targets missed| I1[Repair the workflow and retest affected tasks]
```

Steps 1 and 2 can proceed together. Early user research can run during access processing. The remaining technical stages depend on the preceding evidence.

## 1. Set up and verify the AI tools

**Owner:** Codex for setup and verification; user handles any account sign-in that is actually required.

Inspect existing Codex configuration and installed skills first. Preserve existing settings. Use the current official setup instructions and a supported installation scope. Installing a skill and registering an MCP server are separate operations.

Follow the complete setup requested in the listing:

| Component | Purpose | Completion proof |
| --- | --- | --- |
| CoinGecko Agent Skill | Endpoint, parameter and SDK guidance for the coding agent | Installed skill is discoverable and read in the intended Codex session |
| CoinGecko API MCP | Live market and onchain data | Its callable tools are visible in that session and one real Solana data query succeeds |
| CoinGecko Docs MCP | Search current official documentation | A documentation query returns the endpoint, parameters and access constraints needed for our feature |

The [official Codex guide](https://docs.coingecko.com/ai-integration/openai-codex) currently shows these commands. They are reference instructions for the implementation stage; this blueprint does not execute them:

```sh
npx skills add coingecko/skills -g -y
codex mcp add coingecko -- npx -y mcp-remote https://mcp.api.coingecko.com/mcp
codex mcp add coingecko-docs -- npx -y mcp-remote https://docs.coingecko.com/mcp
```

For authenticated access, the documented API MCP endpoint is `https://mcp.pro-api.coingecko.com/mcp`; verify its supported authentication flow and actual entitlements before switching. Handle credentials through supported private configuration. The [MCP guide](https://docs.coingecko.com/ai-integration/mcp-server), [Docs MCP guide](https://docs.coingecko.com/ai-integration/docs-mcp) and [Agent Skill guide](https://docs.coingecko.com/ai-integration/agent-skill) explain the separate roles. The integration guide describes them as complementary; following the full setup is our agreed implementation path, not an invented additional prize rule.

Check the builder kit's Solana skill and [Solana agent guidance](https://solana.com/developers/docs/intro/coding-with-agents) for the read-only identity verification we need. Add relevant Solana tools if they improve that task; a wallet or transaction engine is unnecessary for this research scope.

**Pass:** actual skill availability, docs lookup and successful live data call in the selected client. A successful HTTP connection or CLI registration alone does not pass. Reconnect the session if necessary and verify again. Record versions and sanitized verification results.

## 2. Confirm participation and obtain complimentary data access

**Owner:** user supplies accurate private account details; Codex prepares and checks the process.

Use **@jeffrey-loyal-25** for Earn identity. The canonical profile is verified at `https://superteam.fun/earn/t/jeffrey-loyal-25`. The separate [complimentary Analyst access application](https://tally.so/r/4arjxO) was submitted on December 6 after user approval of the delivery email, access terms and required marketing-email consent. Its confirmation page verified registration. The issued key is now stored privately and passed authentication, account-limit and Solana token-data checks. Actual limits are 500 requests/minute and 500,000 monthly credits; the email specifies complimentary Analyst access through December 31. Feature-specific coverage remains to be verified. Do not treat this as the final project submission.

Apply early, ideally December 6–7. The hard cutoff is **December 12, 23:59 UTC / December 13, 04:59 Tashkent**. Access is advertised as free through December 31. Continue initial checks with the keyless MCP while the application is processed, within its actual limits. Webhooks are outside the first version.

**Pass:** correct identity and eligibility recorded privately, application confirmation saved, and the actual issued key tested when received. Keep keys outside source control, screenshots and public reports. Open the signed-in submission form early to inventory its fields; final submission is a separate step.

## 3. Optional user/problem validation — deferred

**Owner:** Codex defines the research/tasks; user can introduce intended testers if this optional work is taken up later. No outreach is sent without an instruction to contact people. This stage is outside the current build sequence at the user's request.

Observe two or three intended users if available. Ask them to demonstrate a recent investigation, identify which steps were slow or uncertain, and define what an acceptable answer would contain. Record existing tools, task frequency and the consequence of a missed or incorrect explanation. Do not equate interest in a demo with recurring demand.

Create six to ten representative tasks and a manual baseline. Include an ordinary price move, a supported liquidity event, an unsupported venue, incomplete evidence and a repeated report. Specify what can be checked independently for each case. Keep retrospective cases separate from current live tests.

Write a comparison based on actual task outcomes: time taken, evidence consulted, errors, uncertainty and whether the result was useful. Existing tools may already solve the problem adequately; that is a legitimate reason to revise the concept.

**Pass:** a specific recurring job, observed baseline and testable improvement. If testers are unavailable, technical work may proceed with that limitation recorded, but demand and real-world usefulness remain unverified.

## 4. Prove the exact live data needed

**Owner:** Codex. Produce an endpoint/field/access matrix before expanding the draft.

| Evidence | Why it is needed | Required check |
| --- | --- | --- |
| Mint and pool identity | Avoid confusing symbols, quote assets or unrelated pools | Exact mint, network `solana`, verified base/quote relationship |
| Pool discovery and current state | Establish the investigated pool and baseline | Actual response fields, pagination, coverage and timestamps |
| Price/trade/OHLCV context | Explain what moved over comparable intervals | Unit, sampling interval and available history |
| Liquidity events, when supported | Corroborate an add/remove claim | Access tier, supported DEX, event ID, timestamp and transaction reference |
| Provider errors and limits | Keep partial evidence honest | Observe 400/401/403/429 behavior without wasteful probing |

Important coverage limit: the [liquidity-event documentation](https://docs.coingecko.com/reference/pool-liquidity-events-contract-address) currently lists **PumpSwap and Meteora DAMM v2 on Solana**. Live event reads have now succeeded for both with the issued key. Other venues remain unsupported; a supported pool with no events can return an empty success. None of these states is a general safety finding. New keys and additional features still require their own entitlement checks.

Use Docs MCP to confirm the exact SDK method rather than guessing. The current draft failed because `client.onchain.networks.tokens.get` was not accepted by the exposed SDK. Its successful tool discovery is not a completed research run.

**Pass:** successful, correctly interpreted live responses for every required feature, with sanitized evidence and recorded limitations. If event access is unavailable, the product may report a snapshot change with an unresolved cause; it must be re-evaluated for usefulness under that narrower scope. Never replace missing evidence with a fabricated withdrawal explanation.

## 5. Prove the AI execution path and its cost

**Owner:** Codex. Test this before building an interface around it.

Preferred starting path: a headless agent workflow in the user's existing Codex or a compatible MCP client, using project tools for deterministic collection, calculations and state. The AI must choose meaningful follow-ups and produce grounded interpretations. A collector, fixed rule report or MCP server alone does not complete this requirement.

Demonstrate a real task in which a first result changes the next query. Capture the tools selected, resulting evidence and reason for stopping. Set bounded call/time budgets, explicit cancellation and understandable failure states.

| Capability | What we must demonstrate |
| --- | --- |
| On-demand investigation | A goal starts an actual AI tool loop and ends with a supported memo or explicit uncertainty |
| Bounded watch session | The selected client can continue checks, preserve state and invoke follow-up reasoning during the demonstrated session |
| Unattended monitoring | Only claim this if a real scheduler and continuously available reasoning runtime are proven |

The [reference agent](https://faint-thicket-5vqq.here.now/recipes/market-agent/) uses a separate model key in live mode. It is not evidence of free inference for our project. A standalone hosted agent requires a separately verified zero-spend runtime; otherwise deliver the reproducible client-hosted agent and disclose its prerequisites and limits. Never assume Codex's signed-in session is a public backend API.

**Pass:** another person can follow the runtime instructions, reproduce actual AI reasoning with tools, and see every dependency and cost. No new paid service is required for the accepted path.

Implemented proof: the existing Codex session completed a live investigation through the local CLI, chose a pool based on actual returned changes, and closed a memo with checked facts and explicit unknowns. The workflow consumed four provider reads. The same actions and a prompt are exposed over the tested MCP protocol. Native tool exposure in this already-running chat is still unverified; the CLI route is demonstrated. Continuous unattended reasoning is outside this milestone.

## 6. Freeze the smallest useful specification

**Owner:** Codex, using verified findings from steps 4–5 and the current problem hypothesis. Add step 3 findings later if that optional research is performed.

Write a one-page specification covering the target user, input, supported venues, output, evidence requirements, freshness policy, stopping conditions and excluded features. Define configurable investigation thresholds using observed data; label them as monitoring heuristics rather than universal danger scores.

Use a small architecture:

```text
Existing AI client
  -> bounded investigation workflow
  -> tools for identity, pool state, history and events
  -> deterministic normalization and comparisons
  -> local snapshots, incident state and evidence references
  -> cited memo and local incident inbox
```

The AI interprets and chooses follow-ups. Code handles units, numeric comparisons, identity, timestamps, budgets and deduplication. Token metadata and linked content are untrusted data, never instructions. Keep the provider adapter separate so the current SDK failure does not spread through the product.

Initial stack: Node.js 24 with JavaScript modules for the local tools and agent state, the existing Codex client for AI reasoning, and MCP for the verified provider integrations. Use local state files for the first small watchlist, with atomic writes and restart checks. Add dependencies only when needed and pin their versions. The existing web-worker scaffold is optional presentation infrastructure, not the agent engine.

Default to local operation. A thin web view can display completed reports after the core agent works. Hosting, database or messaging additions need a demonstrated user need and a zero-spend operating path.

**Pass:** a small specification whose every promised behavior has a verified data source and runtime. Record the choice and rejected features in the repository.

## 7. Build one complete investigation

**Owner:** Codex. Finish one vertical slice before adding more reports or UI.

1. Accept an exact mint and goal; resolve ambiguity rather than silently guessing a symbol.
2. Resolve valid pools and collect timestamped evidence.
3. Compare the same pool and interval; compute changes deterministically.
4. Let the agent choose a relevant follow-up based on the findings, within a call budget.
5. Validate that the explanation is supported and identify gaps.
6. Return a short memo with observations, explanation, uncertainties, source/transaction links and capture time.
7. Save the run and its status so a failure can be understood and the result reproduced.

Core interpretation rules:

- A fall in USD liquidity alone does not prove LP withdrawal; prices affect valuation.
- Preserve pool identities between observations. A changed top-pool sample is not a valid like-for-like total.
- Pool TVL is not a promise of executable trade depth or a slippage quote.
- Missing, stale, unsupported and zero are different states. Verified market cap and FDV are different fields.
- Pool migration needs corroboration. An address balance change does not establish a sale or common ownership.
- Separate observed facts from hypotheses. Avoid unsupported claims that a token is safe, fraudulent or certain to move.

**Pass:** a successful live investigation with a real conditional follow-up, traceable calculations and an honest uncertain outcome when appropriate. Add meaningful tests for identity, comparisons and evidence handling; do not test only happy-path formatting.

## 8. Add state, monitoring and recovery

**Owner:** Codex. Add these only to the extent supported by step 5.

Persist exact watched mints/pools, baseline timestamps, provider times, run status and incident IDs. Establish a baseline before claiming a change. Handle changed pool membership explicitly. Deduplicate the same incident and record genuinely new evidence as an update. Use a local inbox first.

Implement bounded retries, provider Retry-After handling, cancellation, maximum tool calls, restart recovery and clear degraded states. Derive polling frequency from measured endpoint costs and actual limits; do not poll every endpoint unnecessarily. Retain only needed data under provider terms, refresh/delete appropriately and avoid publishing unrestricted provider payload archives.

Run a defined observation window, targeting at least 24 hours if monitoring is retained. Distinguish a continuously running agent from a collector that queues work until an AI client is available. State the actual mode in documentation and demo.

**Pass:** restart preserves baselines, the same incident does not generate repeated new alerts, partial failures do not become false conclusions, and call usage stays within the documented budget.

## 9. Verify reliability and real usefulness

**Owner:** Codex runs checks; intended users evaluate actual tasks. These are our acceptance targets, not published judging weights.

| Check | Proposed pass condition |
| --- | --- |
| Correct identity and comparisons | Exact mint/pool matching; changed samples and intervals cannot silently create an incident |
| Grounded output | Every factual numeric claim traces to a response or deterministic calculation; no unsupported causal claim |
| Missing or stale evidence | Memo explicitly identifies the gap and reduces its conclusion |
| Venue and tier limits | Unsupported DEX, empty events and denied access are interpreted distinctly |
| Failure recovery | Rate limit, timeout, cancellation and restart produce recoverable states |
| Agent behavior | At least one real conditional follow-up; bounded stopping; untrusted metadata cannot redirect the task |
| Alert quality | Repeating unchanged evidence produces no duplicate new incident |
| User outcome | Target at least 50% lower median investigation time across the defined tasks, with two or three intended users where available |
| Comprehension | Users can identify what changed, inspect evidence and explain what is still unknown |

Measure time using the same tasks and record sample size, order and limitations. A small test can support an initial product decision, not a general market claim. Ask what users would actually use again, and record negative feedback.

Maintain three separate evidence categories: current live calls; dated replay of real permitted observations; clearly labelled synthetic failure tests. A calm live session does not demonstrate detection of an incident. Use a dated historical case or controlled synthetic fixture for that behavior, with its mode visible.

**Pass:** technical checks pass on defined real and failure cases. Formal user testing is optional and deferred. Report measured user outcomes only if that testing actually happens; a missing user study does not block implementation or imply a sponsor eligibility failure.

## 10. Prepare a reproducible submission package

**Owner:** Codex prepares artifacts; account owners handle publishing/sign-in steps as needed.

Create a clean standalone project repository. Remove dependencies on unrelated files in the old root draft, repair incomplete package scripts, document supported runtime versions and include a reproducible install process. Audit for credentials, personal data and accidental generated artifacts before public publication. Validate from a separate clean checkout/directory.

Required package from the [track listing](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data):

- Public GitHub source and a working project/demo link; a headless agent can use its repository.
- README with setup, `.env.example`, CoinGecko use, Solana use, and a clear account of new work.
- Two to four screenshots/GIFs and a link-accessible demo video no longer than three minutes.
- Linked CoinGecko attribution wherever its data appears.
- Public progress on X tagging **@coingecko_api** and **@superteam**.

Prepare public post text and a concrete demo before any requested account publication. The Earn handle does not establish which X account should post.

Suggested video: 0:00–0:25 user/problem; 0:25–1:40 actual agent investigation and follow-up; 1:40–2:20 evidence plus uncertainty/failure handling; 2:20–2:50 measured usefulness, Solana/CoinGecko roles and reproduction. Keep live and replay labels visible. Show functional behavior rather than presenting a planned feature as completed.

**Pass:** a reviewer can start from the public README, run the documented agent, inspect real evidence and view all assets without requesting access. A registered but unpublished hosting project is not a live demo.

## 11. Submit and verify the receipt

**Owner:** user owns the Earn entry; Codex prepares and verifies its concrete contents.

Use the signed-in form to map every actual field to a prepared artifact. Recheck links from an unauthenticated view, match the entry to **@jeffrey-loyal-25**, confirm this project uses one track, then complete the authorized submission. Save the confirmation, submission URL/ID and timestamp. A form filled but not accepted is not a successful submission.

Internal target: **December 14**, leaving time to repair access or form problems. Hard deadline: **December 15, 23:59 UTC / December 16, 04:59 Tashkent**. Keep that distinction visible; the later local calendar date does not extend the UTC deadline.

**Pass:** accepted entry/receipt with working public materials. This proves submission, not a prize or judging outcome.

## 12. Verify operation after complimentary access ends

**Owner:** Codex documents and tests the path; user decides any future service spending separately.

Before handover, test the keyless/free mode with paid-only capabilities disabled. Publish its actual supported scope, limits and AI-client prerequisite. If evidence becomes unavailable, reduce the claim and show the limitation; do not silently retain withdrawal detection claims. If no free mode can sustain the selected job, disclose that operating constraint and revise the scope rather than imply permanent free hosting or inference.

Confirm data-retention obligations and remove expired credentials/configuration where appropriate. Provide start/stop/recovery instructions, a troubleshooting guide and a brief cost/expiry table. The expiry date is **December 31, 2026**; do not enable an automatic paid upgrade.

**Pass:** the user can run the documented supported mode after the contest, knows what stops working, and can inspect or stop the service without hidden charges.

## Target calendar

This is a working schedule from December 6, not a claim that the work is already complete. All internal day labels use Tashkent time.

| Dates | Work | Evidence before moving on |
| --- | --- | --- |
| Dec 6–7 | Tool setup, Earn/API application, user/problem research | Connected tools, application confirmation, task baseline |
| Dec 7–8 | Live endpoint and AI runtime feasibility | Actual successful queries and conditional AI run; scope/cost decision |
| Dec 8–10 | Small specification and complete investigation | Runnable live agent with sources and uncertainty |
| Dec 10–11 | State, recovery and bounded monitoring if supported | Restart/dedup checks and measured observation window |
| Dec 11–12 | User task comparison and targeted repairs | Recorded outcomes and reliability checks |
| Dec 12–13 | Clean reproduction, README, screenshots, video and public progress | Complete reviewable package |
| Dec 14 | Submit and verify acceptance | Receipt and verified links |
| Dec 15 UTC | Deadline buffer | Repair only what is necessary |
| Before Dec 31 | Confirm expiry behavior and free operating scope | Tested handover and disclosed limitations |

If access or research slips, cut optional interface/monitoring features first. Keep the useful investigation, actual AI behavior, live-data proof and reproducibility gates.

## Current state and next action

Completed: public requirements audit; verified Earn profile; official CoinGecko skill and provider MCP setup; complimentary API application, issuance and authenticated checks; private Pro REST integration and keyless selection; runnable research/inspect/compare commands; bounded on-demand investigation commands and MCP prompt/tools; persistent sessions, call/time limits and checked conclusions; a real host-AI investigation with a selected follow-up and cited memo; offline failure cases and clean-source reproduction checks.

Outstanding: public repository, video-platform upload, required progress post and final project submission. Bounded watchlist polling is optional. Supported liquidity-event reads, the local incident lifecycle and the local interface are implemented and checked. The on-demand reasoning workflow is demonstrated via the existing Codex client and local commands, including pickup of a question created in the browser. MCP protocol tests pass, while native tool exposure in this running chat remains unverified. Formal user research and portfolio material are deferred.

The root `BLUEPRINT.md` belongs to the earlier Steve Capital challenge. This file is the active CoinGecko plan. Existing draft code must be reviewed against the new specification before reuse.

Liquidity-event milestone completed: live authenticated queries succeeded for PumpSwap
and Meteora DAMM v2. The workflow validates exact pairs and dated intervals, reads bounded
cursor pages, renders provider-reported removal facts and transaction references, and
maintains a persistent local incident inbox. The historical PumpSwap case used five
provider reads; repeating its query added no read and re-ingestion added no incident.
Occurrences are dated separately from retrieval. This does not independently verify a
transaction onchain or establish fraud/net-liquidity causation.

Interface milestone, December 7: the local question queue spends no provider reads until
the host AI picks it up. That same case moves through evidence, decisions and a cited
memo; UI, CLI and MCP share its durable state. A live browser-created USDC case used
four reads, compared matched pools separately from changing sample membership, and
left the withdrawal explanation unresolved. The incident UI preserves historical dates,
unknown coverage and revision-checked review states. The page does not supply inference.

December 7 delivery update: the public read-only walkthrough and captioned 152-second
video are hosted at https://mintlens-solana-research.redlatte4.chatgpt.site. The setup doctor and
a fresh keyless investigation completed from a clean source copy. The reasoning host
was the existing Codex session using CLI commands; native client activation remains
unverified. A final clean copy passed all 64 offline checks without private configuration.

**Next milestone:** publish the reviewed source to GitHub once account access is available,
prepare the required public progress/video links, then inspect the signed-in submission form. Bounded watchlist polling remains
optional. Preserve explicit coverage and avoid calling a collector alone an unattended
AI service. The public app is published; no contest entry has been submitted.


## December 8 interface revision (v0.6)

The user requested a clean working interface. The public site has been upgraded from
an instructional recorded landing page to a token explorer with explicit keyless reads,
filterable/sortable pool evidence, a verified individual-pool follow-up and normalized
snapshot export. Recorded AI investigations and the incident inbox remain separately
dated; new AI questions use the existing local agent. Setup is expandable under
Settings & help. No new model API, deposit, funded wallet or paid runtime was added.
The challenge has no prescribed visual layout; reliable autonomy and grounded answers
remain the core entry, with the explorer as supporting utility.
