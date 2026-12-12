import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { research, poolObservation } from '../worker/core.mjs';
import { createInvestigator } from '../src/investigation.mjs';
import { createMcpHandler } from '../src/mcp-server.mjs';
import { MINT, POOL_A, raw } from './fixtures.mjs';
import { TX, event, supportedPool, WINDOW } from './event-fixtures.mjs';
import { transactionFixture } from './solana-fixtures.mjs';

const reason = 'Check the selected source because it can resolve this specific investigation question.';
async function setup(t, { missing = false, failPromotion = false, eventKind = 'remove', operationOverride } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-supplemental-')); t.after(() => rm(root, { recursive: true, force: true }));
  const calls = { rpc: 0, migration: 0, promotion: 0 }; const evidence = raw(); evidence.pools.payload.data = [supportedPool(POOL_A)];
  const provider = { access: { backend: 'synthetic_fixture', liquidityEventsConfigured: true },
    research: address => research(address, { collector: async () => evidence }),
    inspectPool: async address => poolObservation(address, POOL_A, { data: supportedPool(POOL_A) }),
    liquidityEventsPage: async () => ({ data: [event('one', eventKind)], meta: { next_cursor: null } }),
    transactionReader: async () => { calls.rpc++; const response = transactionFixture({ kind: operationOverride ?? (calls.migration || eventKind === 'add' ? 'migration' : 'removal') }); if (missing) response.payload.result = null; return response; },
    migrationObserver: async ({ address }) => {
      calls.migration++; const at = new Date().toISOString();
      return { payload: { address, startedAt: at, endedAt: at, acknowledgedAt: at, reason: 'window_ended', receivedFrames: 2, records: [{ observedAt: at, payload: { mint: address, signature: TX, txType: 'migrate' } }] },
        capturedAt: at, source: { name: 'Synthetic migration capture', endpoint: 'synthetic:stream', url: 'https://pumpportal.fun/data-api/real-time/' } };
    },
    promotionReader: async () => { calls.promotion++; if (failPromotion) throw new Error('untrusted-private-error'); return { payload: [], capturedAt: new Date().toISOString(), source: { name: 'Synthetic promotion context', endpoint: 'synthetic:orders', url: `https://dexscreener.com/solana/${MINT}` } }; },
  };
  const api = createInvestigator({ root, mode: 'synthetic', researcher: provider.research, inspector: provider.inspectPool,
    eventsPage: provider.liquidityEventsPage, transactionReader: provider.transactionReader, migrationObserver: provider.migrationObserver, promotionReader: provider.promotionReader, access: provider.access });
  const state = await api.start({ address: MINT, goal: 'Investigate a specific liquidity or migration reference with checked source evidence.' });
  return { root, api, state, calls, provider };
}
test('an event plus matching decoded RPC operation closes with sources inside the shared six-request budget', async t => {
  const f = await setup(t); const id = f.state.id;
  await f.api.follow({ id, poolAddress: POOL_A, rationale: reason });
  await f.api.events({ id, poolAddress: POOL_A, rationale: reason, ...WINDOW, maxPages: 1 });
  const observed = await f.api.verifyReference({ id, sourceId: 'L1', recordId: event().id, rationale: reason });
  assert.equal(observed.providerReads, 6); assert.equal(observed.transactionChecks[0].report.instructionVerified, true);
  assert.ok(observed.facts.some(f => f.id === 'R1.matching_instruction_count'));
  await f.api.verifyReference({ id, sourceId: 'L1', recordId: event().id, rationale: reason }); assert.equal(f.calls.rpc, 1);
  await assert.rejects(f.api.promotions({ id, rationale: reason }), /call_limit/); assert.equal(f.calls.promotion, 0);
  const done = await f.api.finish({ id, finding: 'withdraw_instruction_observed', factIds: ['R1.matching_instruction_count'], rationale: reason });
  const memo = await readFile(done.result.memoPath, 'utf8'); assert.match(memo, /Pinned IDL/); assert.match(memo, /not actual received quantities/);
  assert.equal(done.result.cause, 'unresolved');
});
test('a missing historical transaction cannot support an independently decoded finding', async t => {
  const f = await setup(t, { missing: true }); const id = f.state.id;
  await f.api.follow({ id, poolAddress: POOL_A, rationale: reason }); await f.api.events({ id, poolAddress: POOL_A, rationale: reason, ...WINDOW, maxPages: 1 });
  const observed = await f.api.verifyReference({ id, sourceId: 'L1', recordId: event().id, rationale: reason });
  assert.equal(observed.transactionChecks[0].status, 'not_found'); assert.ok(!observed.facts.some(f => f.id === 'R1.matching_instruction_count'));
  await assert.rejects(f.api.finish({ id, finding: 'withdraw_instruction_observed', factIds: ['L1.removal_count'], rationale: reason }), /matching successful/);
  assert.ok(observed.limitations.some(item => /limited history/.test(item)));
});
test('migration and neutral promotion context support a saved migration check without extra network retries', async t => {
  const f = await setup(t); const id = f.state.id;
  const migration = await f.api.observeMigrations({ id, rationale: reason, seconds: 3 }); assert.equal(migration.providerReads, 4);
  await f.api.verifyReference({ id, sourceId: 'M1', recordId: TX, rationale: reason });
  const state = await f.api.promotions({ id, rationale: reason }); assert.equal(state.providerReads, 6);
  assert.equal(state.promotionChecks[0].report.orders.length, 0);
  assert.equal(state.promotionChecks[0].response, undefined); assert.equal(state.transactionChecks[0].response, undefined);
  await f.api.observeMigrations({ id, rationale: reason }); await f.api.promotions({ id, rationale: reason });
  assert.deepEqual(f.calls, { rpc: 1, migration: 1, promotion: 1 });
  const done = await f.api.finish({ id, finding: 'migration_instruction_observed', factIds: ['R1.matching_instruction_count'], rationale: reason });
  assert.equal(done.status, 'completed'); assert.ok(done.limitations.some(item => /organic launch/.test(item)));
});
test('an interrupted saved check is not silently repeated after a restart', async t => {
  const f = await setup(t); const id = f.state.id;
  const file = join(f.root, '.local', 'investigations', `${id}.json`);
  const saved = JSON.parse(await readFile(file, 'utf8'));
  saved.providerReads++; saved.promotionChecks = [{ id: 'D1', kind: 'promotion-context check', status: 'pending', rationale: reason, at: saved.startedAt }];
  await writeFile(file, JSON.stringify(saved));
  const restarted = createInvestigator({ root: f.root, mode: 'synthetic', promotionReader: f.provider.promotionReader });
  const state = await restarted.promotions({ id, rationale: reason });
  assert.equal(state.providerReads, 4); assert.equal(state.promotionChecks[0].status, 'pending'); assert.equal(f.calls.promotion, 0);
});
test('unknown references and failed supplemental responses cannot inject facts or leak errors', async t => {
  const f = await setup(t, { failPromotion: true }); const id = f.state.id;
  await assert.rejects(f.api.verifyReference({ id, sourceId: 'L1', recordId: 'invented', rationale: reason }), /not available/);
  assert.equal(f.calls.rpc, 0);
  const state = await f.api.promotions({ id, rationale: reason });
  assert.equal(state.providerReads, 4); assert.equal(state.promotionChecks[0].status, 'unavailable');
  assert.ok(!state.facts.some(f => f.id === 'D1.order_count')); assert.ok(!JSON.stringify(state).includes('untrusted-private-error'));
});
test('MCP exposes the three tools and rejects arbitrary URLs before provider calls', async t => {
  const f = await setup(t); const handle = createMcpHandler({ root: f.root, provider: f.provider, investigator: f.api });
  const tools = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' }); assert.equal(tools.result.tools.length, 15);
  const blocked = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'verify_transaction_reference', arguments: { id: f.state.id, sourceId: 'M1', recordId: TX, rationale: reason, url: 'https://attacker.example' } } });
  assert.equal(blocked.result.isError, true); assert.equal(f.calls.rpc, 0);
  const called = await handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'inspect_promotion_context', arguments: { id: f.state.id, rationale: reason } } });
  assert.equal(called.result.structuredContent.providerReads, 4); assert.equal(f.calls.promotion, 1);
});

test('a saved historical PumpSwap addition can support migration only after matching RPC decoding within six reads', async t => {
  const f = await setup(t, { eventKind: 'add' }), id = f.state.id;
  await f.api.follow({ id, poolAddress: POOL_A, rationale: reason });
  await f.api.events({ id, poolAddress: POOL_A, rationale: reason, ...WINDOW, maxPages: 1 });
  const state = await f.api.verifyReference({ id, sourceId: 'L1', recordId: event().id, rationale: reason });
  assert.equal(state.providerReads, 6); assert.equal(state.transactionChecks[0].report.kind, 'migration');
  assert.equal(state.transactionChecks[0].report.instructionVerified, true); assert.equal(f.calls.migration, 0);
  const done = await f.api.finish({ id, finding: 'migration_instruction_observed', factIds: ['R1.matching_instruction_count'], rationale: reason });
  assert.equal(done.result.finding, 'migration_instruction_observed');
});
test('an ordinary addition is not promoted to a migration when RPC lacks the matching migrate instruction', async t => {
  const f = await setup(t, { eventKind: 'add', operationOverride: 'removal' }), id = f.state.id;
  await f.api.follow({ id, poolAddress: POOL_A, rationale: reason });
  await f.api.events({ id, poolAddress: POOL_A, rationale: reason, ...WINDOW, maxPages: 1 });
  const state = await f.api.verifyReference({ id, sourceId: 'L1', recordId: event().id, rationale: reason });
  assert.equal(state.transactionChecks[0].report.instructionVerified, false);
  await assert.rejects(f.api.finish({ id, finding: 'migration_instruction_observed', factIds: ['L1.removal_count'], rationale: reason }), /matching successful/);
});

test('a submitted historical signature binds to an existing checked pool without fabricating an L1 or M1 report', async t => {
  const f = await setup(t, { eventKind: 'add' }), id = f.state.id;
  await assert.rejects(f.api.verifyReference({ id, sourceId: 'F1', recordId: TX, rationale: reason }), /checked PumpSwap/);
  assert.equal(f.calls.rpc, 0);
  await f.api.follow({ id, poolAddress: POOL_A, rationale: reason });
  await assert.rejects(f.api.verifyReference({ id, sourceId: 'F1', recordId: 'invalid', rationale: reason }), /64-byte/);
  assert.equal(f.calls.rpc, 0);
  const s = await f.api.verifyReference({ id, sourceId: 'F1', recordId: TX, rationale: reason });
  assert.equal(s.providerReads, 5); assert.equal(s.transactionChecks[0].referenceProvenance, 'submitted_signature_for_checked_pool');
  assert.equal(s.transactionChecks[0].report.instructionVerified, true); assert.equal(s.migrationObservations.length, 0); assert.equal(s.eventQueries.length, 0);
  const done = await f.api.finish({ id, finding: 'migration_instruction_observed', factIds: ['R1.matching_instruction_count'], rationale: reason });
  assert.equal(done.result.finding, 'migration_instruction_observed');
});
