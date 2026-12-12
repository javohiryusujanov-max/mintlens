import test from 'node:test';
import assert from 'node:assert/strict';
import { createServerApi } from '../worker/server-api.mjs';
import { createPublicResearchApi } from '../worker/public-api.mjs';
import { KeylessOnchainClient } from '../worker/keyless-rest.mjs';
import { research } from '../worker/core.mjs';
import { MINT, POOL_B, raw } from './fixtures.mjs';
const request = address => new Request('https://mintlens.test/api/research', { method: 'POST', headers: { Origin: 'https://mintlens.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ address }) });

test('server proxy sends the secret only to the fixed Pro host and excludes it from public receipts', async () => {
  const key = 'CG-synthetic-test-key-123456789'; const fixture = raw(); let calls = 0;
  const api = createServerApi({ COINGECKO_PRO_API_KEY: key }, { fetcher: async (url, init) => {
    calls++; assert.equal(new URL(url).origin, 'https://pro-api.coingecko.com'); assert.equal(init.headers['x-cg-pro-api-key'], key);
    return Response.json(fixture[url.includes('/info') ? 'info' : url.includes('/pools') ? 'pools' : 'market'].payload);
  } });
  const response = await api(request(MINT)); const text = await response.text();
  assert.equal(response.status, 200); assert.equal(calls, 3); assert.ok(!text.includes(key));
  const data = JSON.parse(text); assert.equal(data.report.sourceBackend, 'pro_rest'); assert.ok(data.report.sources.every(s => s.httpStatus === 200));
});

test('rate-limit fallback retains exact snapshot identity/time, expires and never crosses mints', async () => {
  let clock = Date.now(), failing = false;
  const api = createPublicResearchApi({ now: () => clock, researcher: async address => {
    if (failing) { const e = new Error('upstream'); e.status = 429; throw e; }
    return research(address, { mode: 'live', collector: async () => raw() });
  } });
  const first = await (await api(request(MINT))).json(); failing = true; clock += 120001;
  const stale = await (await api(request(MINT))).json();
  assert.equal(stale.report.id, first.report.id); assert.equal(stale.cache.stale, true); assert.equal(stale.cache.reason, 'rate_limit'); assert.equal(stale.cache.capturedAt, first.report.completedAt);
  assert.equal((await api(request(POOL_B))).status, 429);
  clock += 3600000; assert.equal((await api(request(MINT))).status, 429);
});

test('retry honors long Retry-After without hammering, caps short retries and preserves status', async () => {
  let calls = 0; const pauses = [];
  const client = new KeylessOnchainClient(async () => { calls++; return new Response(null, { status: 429, headers: { 'Retry-After': '60' } }); }, { sleep: async ms => pauses.push(ms) });
  const result = await client.collect(MINT); assert.equal(calls, 3); assert.equal(pauses.length, 0); assert.ok(Object.values(result).every(s => s.httpStatus === 429));
  calls = 0;
  const short = new KeylessOnchainClient(async () => { calls++; return new Response(null, { status: 503 }); }, { sleep: async ms => pauses.push(ms) });
  await short.collect(MINT); assert.equal(calls, 6); assert.equal(pauses.length, 3);
});
