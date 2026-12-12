# Explorer fetch repair — December 12, 2026 (Tashkent)

Direct diagnostics captured 2026-12-11T19:28:47Z–19:28:55Z (December 12 locally).
These HTTP checks are live observations, separate from synthetic offline tests.

| Preset | Public metadata | Public market | Public pools | Authenticated metadata / market / pools |
| --- | --- | --- | --- | --- |
| USDC | 200 | 200 | 200 | 200 / 200 / 200 |
| Wrapped SOL | 200 | 200 | 429 | 200 / 200 / 200 |
| Migration example | 429 | 429 | 429 | 200 / 200 / 200 |

The sampled public 429 responses had no Access-Control-Allow-Origin header and
Retry-After: 0. This explains how rate limiting can also surface as a browser CORS
failure. The screenshot's exact earlier USDC upstream status was not retained by the
old client and cannot be reconstructed. USDC succeeded during this direct check.
The existing complimentary private key successfully accessed all nine Pro routes;
no new key application or paid upgrade was needed.

## Repair

The hosted explorer now POSTs to a same-origin server API. Only the server sends
COINGECKO_PRO_API_KEY to the fixed pro-api.coingecko.com host using the documented
x-cg-pro-api-key header. No secret enters browser assets, Git or source archives.
Without a configured key, the server explicitly uses the fixed public GeckoTerminal
transport. No silent switch to synthetic values occurs.

Each upstream read has a ten-second timeout and at most one retry. Retry-After is
respected: delays over 1.5 seconds return control to the cache rather than retrying
early. HTTP status codes are retained in source receipts. The existing per-instance
budget limits logical reads; retries can double actual upstream attempts.

Fresh snapshots are reused for two minutes. A successful same-mint snapshot can be
retained for up to one hour during a rate limit or upstream failure. Its original
receipt time and integrity are preserved. The UI explicitly labels rate-limit fallback
and shows the exact ISO capture time. No fixture or different mint supplies fallback.
Cache is currently bounded process/isolate memory: cold starts and multiple instances
are not a durable cache. A first-ever failed lookup cannot honestly display evidence
that has never been captured. Supplementary checks may require refreshing the mint
when a server instance changes or the report is older than ten minutes.

Wrapped SOL loads automatically once on the first explorer visit. A loading state
appears immediately; fresh remote data has no guaranteed one-second response time.
Migration verification still requires an actual matching RPC transaction. Historical
RPC unavailability is not a rug verdict. Price history and execution slippage remain
uncollected; this repair does not invent them or add a backtester.

## Vercel

Import this repository with the project root set to its root directory. Use the
committed vercel.json: Node serverless catch-all API plus the static dist build.
Set COINGECKO_PRO_API_KEY as a server environment variable in Vercel; never prefix
it with NEXT_PUBLIC_ or VITE_. Configure Node 24.x. The build command is
node scripts/build-vercel.mjs and output directory is dist. Disable deployment
protection for the intended public production URL if your account enables it.

Run npm ci, npm test, npm run build:site and node scripts/build-vercel.mjs.
A successful local build is deployment readiness, not proof of a Vercel deployment.

## Production compatibility repair

The first server deployment returned 503 for all three presets before receiving any
upstream HTTP response. The shared client used redirect: error, which the hosted
Cloudflare compatibility settings do not enable. Cloudflare documents that earlier
compatibility dates reject this option before sending the request. Public market
and forensic requests now use redirect: manual and reject every non-2xx response;
redirects are never followed and private headers never reach a redirect destination.
Reference: https://developers.cloudflare.com/workers/runtime-apis/request/
