import test from 'node:test';
import assert from 'node:assert/strict';
import { createDataProvider, ProDataClient } from '../src/provider.mjs';
import { MINT, POOL_A, raw, pool } from './fixtures.mjs';

// Deliberately synthetic credential, never a live key.
const fakeKey = 'CG-' + 'x'.repeat(32);
const currentTime = () => Date.parse('2026-12-07T10:00:00Z');

test('backend sends credentials only in a header to the fixed official host and blocks redirects', async () => {
  const evidence = raw(); let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(new URL(url).origin, 'https://pro-api.coingecko.com');
    assert.equal(options.redirect, 'error');
    assert.ok(options.headers['x-cg-pro-api-key'] === fakeKey);
    assert.ok(!url.includes(fakeKey));
    const path = new URL(url).pathname;
    if (path.endsWith('/info')) return Response.json(evidence.info.payload);
    if (path.endsWith('/pools')) return Response.json(evidence.pools.payload);
    if (path.includes('/pools/')) return Response.json({ data: pool() });
    return Response.json(evidence.market.payload);
  };
  const provider = createDataProvider({ env: { COINGECKO_PRO_API_KEY: fakeKey }, fetcher, now: currentTime, mode: 'synthetic' });
  const report = await provider.research(MINT);
  assert.equal(report.coverage.available, 3);
  assert.equal(report.sourceBackend, 'pro_rest');
  assert.equal(report.mode, 'synthetic');
  assert.equal((await provider.inspectPool(MINT, POOL_A)).address, MINT);
  assert.equal(calls, 4);
  assert.ok(!JSON.stringify(provider).includes(fakeKey));
});

test('HTTP errors and network failures cannot echo credentials from response bodies', async () => {
  const client = new ProDataClient({ key: fakeKey, fetcher: async () => new Response(fakeKey, { status: 401 }) });
  const result = await client.collect(MINT);
  assert.equal(result.market.status, 'unavailable');
  assert.ok(!JSON.stringify(result).includes(fakeKey));
  await assert.rejects(client.inspectPool(MINT, POOL_A), /HTTP 401/);
  const failing = new ProDataClient({ key: fakeKey, fetcher: async () => { throw new Error(fakeKey); } });
  await assert.rejects(failing.inspectPool(MINT, POOL_A), error => !error.message.includes(fakeKey));
});

test('explicit keyless mode and expiry choose a disclosed backend without exposing a key', () => {
  assert.equal(createDataProvider({ env: {}, now: currentTime }).access.backend, 'keyless_mcp');
  assert.equal(createDataProvider({ env: { COINGECKO_PRO_API_KEY: fakeKey, COINGECKO_ACCESS_MODE: 'keyless' }, now: currentTime }).access.reason, 'explicit_keyless');
  const later = () => Date.parse('2027-01-01T10:00:00Z');
  const expired = createDataProvider({ env: { COINGECKO_PRO_API_KEY: fakeKey }, now: later });
  assert.equal(expired.access.reason, 'access_expired');
  assert.equal(expired.access.backend, 'keyless_mcp');
  assert.throws(() => createDataProvider({ env: { COINGECKO_PRO_API_KEY: fakeKey, COINGECKO_ACCESS_MODE: 'pro' }, now: later }), /expired/);
  assert.throws(() => createDataProvider({ env: { COINGECKO_ACCESS_MODE: 'unknown' }, now: currentTime }), /must be/);
});
