import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { research, poolObservation } from '../worker/core.mjs';
import { createInvestigator } from '../src/investigation.mjs';
import { MINT, POOL_A, raw } from './fixtures.mjs';
import { supportedPool, WINDOW, event } from './event-fixtures.mjs';

const reason = 'Check the verified pool events in the explicit historical interval.';
async function setup(t, { pages, dex = 'pumpswap', authenticated = true, policy } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-event-workflow-')); t.after(() => rm(root, { recursive: true, force: true }));
  let calls = 0; const evidence = raw(); evidence.pools.payload.data = [supportedPool(POOL_A, dex)];
  const api = createInvestigator({ root, mode: 'synthetic', ...(policy ? { policy } : {}), access: { backend: 'synthetic_fixture', liquidityEventsConfigured: authenticated },
    researcher: address => research(address, { collector: async () => evidence }),
    inspector: async address => poolObservation(address, POOL_A, { data: supportedPool(POOL_A, dex) }),
    eventsPage: async (_pool, options) => { calls++; return pages ? pages(calls, options) : { data: [event()], meta: { next_cursor: null } }; } });
  const state = await api.start({ address: MINT, goal: 'Investigate whether the selected historical interval includes provider-reported liquidity removals.' });
  return { api, state, calls: () => calls };
}
async function verified(f) { await f.api.follow({ id: f.state.id, poolAddress: POOL_A, rationale: reason }); }
const query = f => ({ id: f.state.id, poolAddress: POOL_A, rationale: reason, ...{ since: WINDOW.since, until: WINDOW.until } });

test('historical removal evidence creates a cited finding and one persistent incident', async t => {
  const f = await setup(t);
  await assert.rejects(f.api.events(query(f)), /successful follow-up/);
  await verified(f); const observed = await f.api.events(query(f));
  assert.equal(observed.providerReads, 5); assert.equal(observed.eventQueries[0].historical, true);
  assert.equal(observed.eventQueries[0].report.summary.removals, 1);
  await f.api.events(query(f)); assert.equal(f.calls(), 1);
  assert.equal((await f.api.listIncidents()).total, 1);
  const done = await f.api.finish({ id: f.state.id, finding: 'removal_events_observed', factIds: ['L1.removal_count'], rationale: reason });
  const memo = await readFile(done.result.memoPath, 'utf8');
  assert.match(memo, /Historical interval/); assert.match(memo, /\[L1P1\]\(#l1p1\)/); assert.equal(done.result.cause, 'unresolved');
});

test('unsupported venue and keyless access do not trigger event requests or zero-event claims', async t => {
  for (const options of [{ dex: 'raydium-clmm' }, { authenticated: false }]) {
    const f = await setup(t, options); await verified(f); const observed = await f.api.events(query(f));
    assert.equal(f.calls(), 0); assert.equal(observed.providerReads, 4);
    assert.ok(observed.eventQueries[0].status.startsWith('unsupported_'));
    assert.ok(!observed.facts.some(fact => fact.id === 'L1.removal_count'));
  }
});

test('cursor pagination shares the investigation budget and deduplicates overlaps', async t => {
  const f = await setup(t, { pages: (call, options) => {
    if (call === 1) return { data: [event()], meta: { next_cursor: 'opaque-cursor' } };
    assert.equal(options.cursor, 'opaque-cursor'); return { data: [event(), event('second')], meta: { next_cursor: null } };
  } });
  await verified(f); const observed = await f.api.events(query(f));
  assert.equal(f.calls(), 2); assert.equal(observed.providerReads, 6);
  assert.equal(observed.eventQueries[0].report.summary.removals, 2);
  assert.equal(observed.eventQueries[0].report.coverage.duplicates, 1);
  assert.ok(observed.stopReasons.includes('call_limit'));
});

test('an expired cursor keeps earlier evidence partial without restarting or spending more calls', async t => {
  const f = await setup(t, { pages: call => {
    if (call === 1) return { data: [event()], meta: { next_cursor: 'expired' } };
    const error = new Error('Bad cursor'); error.status = 400; throw error;
  } });
  await verified(f); const observed = await f.api.events(query(f));
  assert.equal(observed.eventQueries[0].status, 'partial');
  assert.equal(observed.eventQueries[0].report.coverage.failure, 'cursor_or_venue_error');
  assert.equal(observed.providerReads, 6); await f.api.events(query(f)); assert.equal(f.calls(), 2);
});

test('no remaining read budget supplies no event facts and cannot support a removal finding', async t => {
  const f = await setup(t, { policy: { maxProviderReads: 4, maxDurationMs: 60000 } });
  await verified(f); const observed = await f.api.events(query(f));
  assert.equal(f.calls(), 0); assert.equal(observed.eventQueries[0].status, 'unavailable');
  await assert.rejects(f.api.finish({ id: f.state.id, finding: 'removal_events_observed', factIds: ['sample.pool_count'], rationale: reason }), /verified in-window/);
});
