import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInvestigator } from '../src/investigation.mjs';
import { research, poolObservation } from '../worker/core.mjs';
import { saveResearch } from '../src/store.mjs';
import { MINT, POOL_A, POOL_B, raw, pool } from './fixtures.mjs';

const reason = 'Verify the selected pool using its own response before drawing a conclusion.';
const question = 'Investigate the sampled pool liquidity and identify the evidence still missing.';
async function setup(t, { evidence, inspector, policy, now } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-investigation-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  let calls = 0;
  const options = { root, mode: 'synthetic', researcher: () => research(MINT, { collector: async () => evidence ?? raw() }),
    inspector: async (mint, poolAddress) => { calls++; return inspector ? inspector(mint, poolAddress) : poolObservation(mint, poolAddress, { data: pool(poolAddress) }); } };
  if (policy) options.policy = policy;
  if (now) options.now = now;
  return { root, options, api: createInvestigator(options), calls: () => calls };
}

test('host decisions survive restart and finish as a cited, checked memo', async t => {
  const f = await setup(t);
  const started = await f.api.start({ address: MINT, goal: question });
  assert.equal(started.mode, 'synthetic');
  assert.equal(started.providerReads, 3);
  const resumed = createInvestigator(f.options);
  const followed = await resumed.follow({ id: started.id, poolAddress: POOL_A, rationale: reason });
  assert.ok(followed.facts.some(fact => fact.id === 'F1.liquidity_usd'));
  const done = await resumed.finish({ id: started.id, finding: 'snapshot_reviewed', factIds: ['sample.pool_count', 'F1.liquidity_usd'], rationale: reason });
  const memo = await readFile(done.result.memoPath, 'utf8');
  assert.equal(done.status, 'completed');
  assert.match(memo, /Evidence mode: synthetic/);
  assert.match(memo, /\[F1\]\(#f1\)/);
  assert.match(memo, /Causal status: unresolved/);
  assert.equal((await resumed.finish({ id: started.id, finding: 'insufficient_evidence', factIds: [], rationale: reason })).result.finding, 'snapshot_reviewed');
  await assert.rejects(resumed.follow({ id: started.id, poolAddress: POOL_B, rationale: reason }), /completed/);
});

test('unavailable data permits an honest stop and cannot certify a checked snapshot', async t => {
  const f = await setup(t, { evidence: {} });
  const started = await f.api.start({ address: MINT, goal: question });
  assert.deepEqual(started.facts, []);
  assert.ok(started.stopReasons.includes('no_pool_evidence'));
  await assert.rejects(f.api.follow({ id: started.id, poolAddress: POOL_A, rationale: reason }), /Stop querying/);
  await assert.rejects(f.api.finish({ id: started.id, finding: 'snapshot_reviewed', factIds: [], rationale: reason }), /checked observations/);
  const done = await f.api.finish({ id: started.id, finding: 'insufficient_evidence', factIds: [], rationale: reason });
  assert.match(await readFile(done.result.memoPath, 'utf8'), /insufficient/);
  assert.equal(f.calls(), 0);
});

test('unknown facts, unsupported causal verdicts and unobserved pools are rejected', async t => {
  const f = await setup(t); const state = await f.api.start({ address: MINT, goal: question });
  await assert.rejects(f.api.finish({ id: state.id, finding: 'withdrawal_confirmed', factIds: [], rationale: reason }), /not supported/);
  await assert.rejects(f.api.finish({ id: state.id, finding: 'insufficient_evidence', factIds: ['made.up.fact'], rationale: reason }), /unavailable/);
  await assert.rejects(f.api.follow({ id: state.id, poolAddress: MINT, rationale: reason }), /from this investigation/);
  assert.equal((await f.api.get({ id: state.id })).providerReads, 3);
  assert.equal(f.calls(), 0);
  await assert.rejects(f.api.get({ id: '../outside' }), /Invalid investigation ID/);
});

test('duplicate follow-ups cost nothing extra; the next distinct query obeys the budget', async t => {
  const evidence = raw(); evidence.pools.payload.data.push(pool(POOL_B));
  const f = await setup(t, { evidence, policy: { maxProviderReads: 4, maxDurationMs: 60000 } });
  const state = await f.api.start({ address: MINT, goal: question });
  await f.api.follow({ id: state.id, poolAddress: POOL_A, rationale: reason });
  await f.api.follow({ id: state.id, poolAddress: POOL_A, rationale: reason });
  await assert.rejects(f.api.follow({ id: state.id, poolAddress: POOL_B, rationale: reason }), /call_limit/);
  assert.equal(f.calls(), 1);
  assert.equal((await f.api.get({ id: state.id })).providerReads, 4);
});

test('time expiry stops network work while allowing a supported final memo', async t => {
  let clock = Date.now();
  const f = await setup(t, { now: () => clock, policy: { maxProviderReads: 6, maxDurationMs: 1000 } });
  const state = await f.api.start({ address: MINT, goal: question }); clock += 1001;
  await assert.rejects(f.api.follow({ id: state.id, poolAddress: POOL_A, rationale: reason }), /time_limit/);
  const done = await f.api.finish({ id: state.id, finding: 'insufficient_evidence', factIds: [], rationale: reason });
  assert.match(await readFile(done.result.memoPath, 'utf8'), /time limit ended/);
  assert.equal(f.calls(), 0);
});

test('failed or wrong-identity follow-ups supply no facts and retain their call cost', async t => {
  const f = await setup(t, { inspector: async () => poolObservation(MINT, POOL_B, { data: pool(POOL_B) }) });
  const state = await f.api.start({ address: MINT, goal: question });
  const failed = await f.api.follow({ id: state.id, poolAddress: POOL_A, rationale: reason });
  assert.equal(failed.followups[0].status, 'unavailable');
  assert.equal(failed.providerReads, 4);
  assert.ok(!failed.facts.some(fact => fact.id.startsWith('F1.')));
});

test('a damaged old baseline does not discard fresh usable evidence', async t => {
  const f = await setup(t);
  const dir = join(f.root, '.local', 'latest'); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${MINT}.json`), 'corrupt');
  const state = await f.api.start({ address: MINT, goal: question });
  assert.equal(state.pools.length, 1);
  assert.ok(state.baselineWarning);
  assert.equal(state.comparison, null);
  assert.ok(state.facts.some(fact => fact.id === 'sample.pool_count'));
});

test('sample-change finding requires actual changed identities and matching fact IDs', async t => {
  const evidence = raw(); evidence.pools.payload.data = [pool(POOL_B)];
  const f = await setup(t, { evidence });
  const previous = await research(MINT, { collector: async () => raw() });
  previous.completedAt = new Date(Date.now() - 60000).toISOString();
  previous.sources.forEach(source => { source.observedAt = previous.completedAt; });
  await saveResearch(f.root, previous);
  const state = await f.api.start({ address: MINT, goal: question });
  assert.equal(state.comparison.sample.matchedPoolCount, 0);
  await assert.rejects(f.api.finish({ id: state.id, finding: 'same_pool_change_observed', factIds: ['comparison.added_pool_count'], rationale: reason }), /like-for-like/);
  const done = await f.api.finish({ id: state.id, finding: 'sample_changed', factIds: ['comparison.added_pool_count', 'comparison.removed_pool_count'], rationale: reason });
  assert.equal(done.result.cause, 'unresolved');
  assert.match(await readFile(done.result.memoPath, 'utf8'), /\[B3\]\(#b3\)/);
});

test('active session lock rejects a competing action without an extra provider request', async t => {
  let release; let entered;
  const gate = new Promise(resolve => { release = resolve; });
  const signal = new Promise(resolve => { entered = resolve; });
  const f = await setup(t, { inspector: async (mint, poolAddress) => { entered(); await gate; return poolObservation(mint, poolAddress, { data: pool(poolAddress) }); } });
  const state = await f.api.start({ address: MINT, goal: question });
  const pending = f.api.follow({ id: state.id, poolAddress: POOL_A, rationale: reason });
  await signal;
  try { await assert.rejects(f.api.finish({ id: state.id, finding: 'insufficient_evidence', factIds: [], rationale: reason }), /busy/); }
  finally { release(); }
  await pending; assert.equal(f.calls(), 1);
});

test('a live runtime cannot resume a synthetic fixture as a live investigation', async t => {
  const f = await setup(t); const state = await f.api.start({ address: MINT, goal: question });
  const different = createInvestigator({ ...f.options, mode: 'live' });
  await assert.rejects(different.get({ id: state.id }), /do not mix/);
});
