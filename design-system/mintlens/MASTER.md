# MintLens interface

Revised December 8, 2026 after the user's request for a clean working interface.
The main product is a bounded Solana liquidity investigation agent, not an onboarding
page. The public site also provides real, read-only token/pool lookups. Saved AI cases
are dated recordings; a new AI investigation uses the local workspace and host client.
A deterministic snapshot must never be described as an AI conclusion.

Use a compact charcoal sidebar, pale cool workspace, white evidence panels, restrained
green actions, subtle borders and system sans-serif type. Retain the MintLens mark.
The UI/UX search verified minimal Swiss grid/layout guidance. Its generic sales-page,
portfolio and futuristic type recommendations do not fit a working research console;
we do not apply those. This is a task-first application, with no decorative market charts.

Navigation: Token explorer, Investigations, Incident inbox. Settings & help sits at the
bottom. The explorer begins with an exact-mint input. Results have four source-linked
metrics, sortable/filterable pools, individual pool checks, deterministic checks and
sources. Exports preserve the actual capture. Investigations show questions, progress,
cited findings, source evidence and recorded AI decisions. Setup belongs in expandable
help sections. Remove repeated instructional banners and marketing sections.

Tokens live in web/styles.css: charcoal #142A31, text #152D35, muted #566B73,
background #F6F8F8, primary #0B6E54. Base text 16px, controls and labels 14px,
secondary capture metadata 12–13px. Numeric figures use tabular alignment. Controls
have 44px targets, visible focus and text status. Support reduced motion. Tables may
scroll in their own containers; the document must fit 375, 768, 1024 and 1440px widths.
No external font, icon or image dependency. Render all untrusted metadata as text.

Honesty is part of the layout: source retrieval dates, recorded case labels, unknown
values, pool sample coverage, unresolved causality and CoinGecko attribution remain
visible where needed. No invented live activity, safety verdicts, trading claims or
promises of unattended AI. The public explorer uses a same-origin server proxy with a private runtime CoinGecko key. No credential or model session enters browser assets.

December 12 UI implementation: the explorer now uses a token summary, evidence-coverage
strip, real returned-pool liquidity bars, a decoded migration trail, token controls,
promotion context and an expandable source-receipt index. Detailed provider checks
remain in an expandable tools panel. No risk score, synthetic price history, slippage
ladder or LP-burn percentage is shown. Missing RPC history remains explicitly unverified.

December 12 chart upgrade: hourly observed CoinGecko candles and volume, explicit
pool selector, accessible candle table, indicative Jupiter v2 buy-route impact bars,
USD conversion from a captured input-token price, separate execution-versus-spot
comparison and fee fields. Both chart inputs carry capture times and fingerprints.
No risk gauge, invented LP distribution or inferred rug verdict. Additional providers
are named as not configured rather than presented as connected. Market panels load
independently. Keyless Jupiter reads are spaced by at least 2.1 seconds.

December 12 RugCheck integration: a server-proxied provider panel shows per-pool LP
locked percentage, top-token-account concentration, creator raw balance and attributed
creator/insider/risk flags. Each carries source G1 and a capture fingerprint. Missing
burn percentages and wallet ownership stay explicitly unestablished. Live confirmed
PublicNode RPC authority readings remain primary; no Helius credential is needed.
