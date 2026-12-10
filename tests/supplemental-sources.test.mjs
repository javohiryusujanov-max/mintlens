import test from 'node:test';
import assert from 'node:assert/strict';
import { createTransactionReader, createPromotionReader, RPC_ENDPOINTS } from '../src/supplemental-data.mjs';
import { captureMigrations, normalizeMigrationCapture, MIGRATION_STREAM } from '../src/migration-observer.mjs';
import { normalizePromotions } from '../src/promotion-context.mjs';
import { MINT, OTHER_MINT } from './fixtures.mjs';
import { TX } from './event-fixtures.mjs';

const at = '2026-12-09T10:00:00.000Z';
test('RPC uses one fixed read-only request, with no redirect or caller-supplied URL', async () => {
  let calls = 0;
  const read = createTransactionReader({ fetcher: async (url, options) => {
    calls++; assert.equal(url, RPC_ENDPOINTS.publicnode); assert.equal(options.redirect, 'error');
    const request = JSON.parse(options.body); assert.equal(request.method, 'getTransaction');
    assert.deepEqual(request.params, [TX, { encoding: 'json', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]);
    return Response.json({ jsonrpc: '2.0', id: 1, result: null });
  } });
  assert.equal((await read(TX)).payload.result, null); assert.equal(calls, 1);
  await assert.rejects(read('https://attacker.example'), /signature/); assert.equal(calls, 1);
  assert.throws(() => createTransactionReader({ provider: 'https://attacker.example' }), /PROVIDER/);
});
test('failed, mismatched and oversized source responses cannot leak bodies or silently retry', async () => {
  let calls = 0;
  const read = createTransactionReader({ fetcher: async () => { calls++; return new Response('private-error-body', { status: 429 }); } });
  await assert.rejects(read(TX), error => /429/.test(error.message) && !error.message.includes('private-error-body')); assert.equal(calls, 1);
  await assert.rejects(createTransactionReader({ fetcher: async () => Response.json({ jsonrpc: '2.0', id: 2, result: null }) })(TX), /valid transaction/);
  await assert.rejects(createTransactionReader({ fetcher: async () => new Response(' '.repeat(2097153)) })(TX), /oversized/);
});
test('promotion records retain their scope and reject mismatched mint or unknown order status', async () => {
  const read = createPromotionReader({ fetcher: async (url, options) => {
    assert.equal(url, `https://api.dexscreener.com/orders/v1/solana/${MINT}`); assert.equal(options.method, undefined);
    assert.equal(options.headers.authorization, undefined);
    return Response.json([{ type: 'tokenProfile', status: 'processing', paymentTimestamp: 1796810400000 }]);
  } });
  const report = await normalizePromotions(MINT, await read(MINT), 'D1');
  assert.equal(report.orders[0].status, 'processing'); assert.match(report.scope, /not proof of payer/);
  const partial = await normalizePromotions(MINT, { ...await read(MINT), payload: [
    { type: 'tokenAd', status: 'approved', tokenAddress: OTHER_MINT }, { type: 'tokenAd', status: 'organic' }] }, 'D1');
  assert.equal(partial.status, 'partial'); assert.equal(partial.invalidRecords, 2);
  const empty = await normalizePromotions(MINT, { ...await read(MINT), payload: { orders: [] } }, 'D1');
  assert.equal(empty.orders.length, 0); assert.match(empty.scope, /cannot establish an organic launch/);
});
class MigrationSocket extends EventTarget {
  constructor(url) { super(); assert.equal(url, MIGRATION_STREAM); queueMicrotask(() => this.dispatchEvent(new Event('open'))); }
  send(text) {
    assert.deepEqual(JSON.parse(text), { method: 'subscribeMigration' });
    queueMicrotask(() => {
      for (const item of [{ message: "Subscribed to 'migration' events." }, { mint: OTHER_MINT, signature: TX },
        { mint: MINT, signature: TX, txType: 'migrate' }, { mint: MINT, signature: TX, txType: 'migrate' }]) this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(item) }));
    });
  }
  close() { this.dispatchEvent(new Event('close')); }
}
test('a bounded migration session only subscribes to the free channel, filters the mint and deduplicates reports', async () => {
  const captured = await captureMigrations({ address: MINT, durationMs: 5, WebSocketClass: MigrationSocket, now: () => Date.parse(at) });
  assert.equal(captured.payload.reason, 'window_ended');
  assert.equal(captured.payload.records.length, 2); // The private capture retains matching frames for provenance.
  const report = await normalizeMigrationCapture(MINT, captured, 'M1');
  assert.equal(report.records.length, 1); assert.equal(report.records[0].id, TX); assert.match(report.scope, /cannot rule out an earlier migration/);
});
test('a stream without acknowledged subscription supplies no positive migration report', async () => {
  const response = { payload: { address: MINT, startedAt: at, endedAt: at, acknowledgedAt: null, reason: 'connection_closed', receivedFrames: 1, records: [{ observedAt: at, payload: { mint: MINT, signature: TX } }] },
    capturedAt: at, source: { name: 'Synthetic migration capture', endpoint: MIGRATION_STREAM, url: 'https://pumpportal.fun/data-api/real-time/' } };
  const result = await normalizeMigrationCapture(MINT, response, 'M1');
  assert.equal(result.status, 'unavailable'); assert.equal(result.records.length, 0);
  await assert.rejects(normalizeMigrationCapture(OTHER_MINT, response, 'M1'), /identity/);
});
