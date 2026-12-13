import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicForensicReaders, normalizeMintAccount, PUBLIC_RPC } from '../worker/public-forensics.mjs';
import { createPublicResearchApi } from '../worker/public-api.mjs';
import { research } from '../worker/core.mjs';
import { MINT, OTHER_MINT, raw } from './fixtures.mjs';
import { TX } from './event-fixtures.mjs';
import { transactionFixture } from './solana-fixtures.mjs';

const accountPayload = () => ({ jsonrpc: '2.0', id: 1, result: { context: { slot: 100 }, value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', executable: false,
  data: { parsed: { type: 'mint', info: { decimals: 6, isInitialized: true, supply: '12345678901234567890', mintAuthority: null, freezeAuthority: OTHER_MINT } } } } } });
const req = (path, body) => new Request(`https://mintlens.test${path}`, { method: 'POST', headers: { Origin: 'https://mintlens.test', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const researcher = address => research(address, { mode: 'live', collector: async () => raw() });
const start = async api => (await (await api(req('/api/research', { address: MINT }))).json()).report;

test('public context fetches the exact mint from fixed RPC and orders routes and keeps receipts', async () => {
  const calls = [];
  const readers = createPublicForensicReaders({ fetcher: async (url, init) => {
    calls.push({ url, init }); assert.equal(init.credentials, 'omit'); assert.equal(init.redirect, 'manual');
    if (url === PUBLIC_RPC) {
      const body = JSON.parse(init.body); assert.equal(body.method, 'getAccountInfo'); assert.equal(body.params[0], MINT);
      assert.equal(body.params[1].commitment, 'confirmed'); return Response.json(accountPayload());
    }
    assert.equal(url, `https://api.dexscreener.com/orders/v1/solana/${MINT}`);
    return Response.json({ orders: [{ type: 'tokenProfile', status: 'approved', chainId: 'solana', tokenAddress: MINT }], boosts: [] });
  } });
  const result = await readers.context(MINT);
  assert.equal(calls.length, 2); assert.equal(result.account.status, 'available'); assert.equal(result.account.supplyRaw, '12345678901234567890');
  assert.equal(result.account.mintAuthority, 'revoked'); assert.equal(result.account.freezeAuthority, 'active');
  assert.equal(result.promotions.orders[0].status, 'approved');
  assert.match(result.account.source.sha256, /^[a-f0-9]{64}$/); assert.match(result.promotions.source.sha256, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(result).includes('payload')); assert.equal(result.mode, 'live');
});

test('CORS/network, rate limit and malformed source failures stay unavailable without zeros or samples', async () => {
  for (const fetcher of [async () => { throw new TypeError('Failed to fetch'); }, async () => new Response('', { status: 429 }), async () => Response.json({ result: { value: {} } })]) {
    const result = await createPublicForensicReaders({ fetcher }).context(MINT);
    assert.equal(result.account.status, 'unavailable'); assert.equal(result.promotions.status, 'unavailable');
    assert.equal(result.account.supplyRaw, undefined); assert.equal(result.promotions.orders, undefined);
    assert.equal(result.account.source.sha256, undefined);
  }
});

test('empty promotion orders differ from a source failure; mismatched mint records are excluded', async () => {
  const readers = payload => createPublicForensicReaders({ fetcher: async url => Response.json(url === PUBLIC_RPC ? accountPayload() : payload) });
  const empty = await readers([]).context(MINT); assert.equal(empty.promotions.status, 'available'); assert.deepEqual(empty.promotions.orders, []);
  const wrong = await readers([{ type: 'tokenProfile', status: 'approved', tokenAddress: OTHER_MINT }]).context(MINT);
  assert.equal(wrong.promotions.status, 'partial'); assert.deepEqual(wrong.promotions.orders, []); assert.equal(wrong.promotions.invalidRecords, 1);
});

test('RPC not-found, unsupported accounts and missing authority fields never become confirmed mint state', async () => {
  const missing = accountPayload(); missing.result.value = null;
  assert.equal((await normalizeMintAccount(MINT, missing, {})).status, 'not_found');
  const nonMint = accountPayload(); nonMint.result.value.owner = MINT;
  assert.equal((await normalizeMintAccount(MINT, nonMint, {})).status, 'not_mint');
  const incomplete = accountPayload(); delete incomplete.result.value.data.parsed.info.mintAuthority;
  await assert.rejects(normalizeMintAccount(MINT, incomplete, {}), /Invalid mint/);
  const wrongEnvelope = accountPayload(); wrongEnvelope.id = 2;
  await assert.rejects(normalizeMintAccount(MINT, wrongEnvelope, {}), /Invalid RPC/);
});

test('browser migration verification uses the pinned decoder and missing RPC history stays unverified', async () => {
  const reference = { signature: TX, transactionUrl: `https://explorer.solana.com/tx/${TX}`, destinationPool: null };
  const response = transactionFixture({ kind: 'migration' });
  const readers = createPublicForensicReaders({ now: () => Date.parse(response.capturedAt), fetcher: async (url, init) => {
    assert.equal(url, PUBLIC_RPC); const request = JSON.parse(init.body); assert.equal(request.method, 'getTransaction'); assert.equal(request.params[0], TX);
    return Response.json({ ...response.payload, jsonrpc: '2.0', id: 1 });
  } });
  assert.equal((await readers.verifyMigration(MINT, reference)).instructionVerified, true);
  const missing = createPublicForensicReaders({ fetcher: async () => Response.json({ jsonrpc: '2.0', id: 1, result: null }) });
  const result = await missing.verifyMigration(MINT, reference); assert.equal(result.status, 'not_found'); assert.equal(result.instructionVerified, false);
});

test('public supplementary calls require a real recent report and an observed migration signature', async () => {
  let calls = 0;
  const api = createPublicResearchApi({ researcher, forensicReaders: { context: async () => { calls++; return { address: MINT }; } } });
  assert.equal((await api(req('/api/context', { address: MINT, reportId: 'invented' }))).status, 409);
  const report = await start(api), args = { address: MINT, reportId: report.id };
  assert.equal((await api(req('/api/context', { ...args, endpoint: 'https://foreign.test' }))).status, 400);
  assert.equal((await api(req('/api/migration-transaction', { ...args, signature: TX }))).status, 409);
  assert.equal(calls, 0);
  const first = await (await api(req('/api/context', args))).json(), cached = await (await api(req('/api/context', args))).json();
  assert.equal(first.providerReads, 2); assert.equal(cached.providerReads, 0); assert.equal(calls, 1);
});

test('failed supplementary calls consume their bounded budget without consuming CoinGecko capacity', async () => {
  let calls = 0;
  const api = createPublicResearchApi({ researcher, forensicReaders: { context: async () => { calls++; throw new Error('source unavailable'); } } });
  const report = await start(api), args = { address: MINT, reportId: report.id };
  for (let i = 0; i < 4; i++) assert.equal((await api(req('/api/context', args))).status, 503);
  assert.equal((await api(req('/api/context', args))).status, 429); assert.equal(calls, 4);
  assert.equal((await api(req('/api/research', { address: MINT }))).status, 200);
});

test('a bounded migration window is shared and only its matching saved record can reach RPC', async () => {
  let release, windows = 0, verified = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const api = createPublicResearchApi({ researcher, forensicReaders: {
    migrations: async () => { windows++; await gate; return { records: [{ signature: TX, mint: MINT }] }; },
    verifyMigration: async (address, record) => { assert.equal(address, MINT); assert.equal(record.signature, TX); verified++; return { instructionVerified: false, status: 'not_found' }; },
  } });
  const report = await start(api), args = { address: MINT, reportId: report.id };
  const first = api(req('/api/migrations', args)), second = api(req('/api/migrations', args));
  await new Promise(resolve => setTimeout(resolve, 5)); release();
  await Promise.all([first, second]); assert.equal(windows, 1);
  const result = await (await api(req('/api/migration-transaction', { ...args, signature: TX }))).json();
  assert.equal(verified, 1); assert.equal(result.result.instructionVerified, false);
});

test('public research rejects synthetic, replay and zero-source reports instead of serving samples', async () => {
  for (const mode of ['synthetic', 'replay', 'live']) {
    const api = createPublicResearchApi({ researcher: async address => { const report = await researcher(address); report.mode = mode;
      if (mode === 'live') report.coverage.available = 0; return report; } });
    const response = await api(req('/api/research', { address: MINT })); assert.equal(response.status, 503);
    const body = await response.json(); assert.equal(body.report, undefined); assert.equal(body.code, 'sources_unavailable');
  }
});

test('migration RPC fails over once, retains the responding source, and still decodes the exact mint and pool', async () => {
  const calls = [], fixture = transactionFixture({ kind: 'migration_v2' });
  const readers = createPublicForensicReaders({ now: () => Date.parse(fixture.capturedAt), fetcher: async (url, init) => {
    calls.push(url); assert.equal(JSON.parse(init.body).method, 'getTransaction'); assert.equal(init.credentials, 'omit');
    if (url === PUBLIC_RPC) throw new TypeError('Transient network failure');
    assert.equal(url, 'https://api.mainnet-beta.solana.com'); return Response.json(fixture.payload);
  } });
  const result = await readers.verifyMigration(MINT, { signature: TX, transactionUrl: `https://explorer.solana.com/tx/${TX}` });
  assert.equal(calls.length, 2); assert.equal(result.instructionVerified, true);
  assert.equal(result.source.provider, 'Solana public RPC'); assert.match(result.source.endpoint, /api\.mainnet-beta\.solana\.com/);
  assert.equal(result.transportAttempts[0].status, 'unavailable'); assert.equal(result.transportAttempts[1].status, 'returned');
});
test('a returned failed transaction cannot be overwritten by a favorable fallback', async () => {
  const fixture = transactionFixture({ kind: 'migration' }); fixture.payload.result.meta.err = { InstructionError: [0, 'Custom'] }; let calls = 0;
  const reader = createPublicForensicReaders({ fetcher: async () => { calls++; return Response.json(fixture.payload); } });
  const result = await reader.verifyMigration(MINT, { signature: TX, transactionUrl: `https://explorer.solana.com/tx/${TX}` });
  assert.equal(calls, 1); assert.equal(result.instructionVerified, false); assert.equal(result.status, 'transaction_failed');
});
test('transient migration failures are not cached and every possible RPC attempt reserves budget', async () => {
  let calls = 0;
  const api = createPublicResearchApi({ researcher, forensicReaders: { verifyMigration: async () => {
    calls++; return { status: 'unavailable', instructionVerified: false, transportAttempts: [{ status: 'unavailable' }, { status: 'unavailable' }] };
  } } });
  const report = await start(api), args = { address: MINT, reportId: report.id, signature: TX };
  for (let i = 0; i < 4; i++) { const response = await api(req('/api/migration-reference', args)); assert.equal(response.status, 200); const body = await response.json(); assert.equal(body.providerReads, 2); assert.equal(body.cached, false); }
  assert.equal(calls, 4); assert.equal((await api(req('/api/migration-reference', args))).status, 429);
});
