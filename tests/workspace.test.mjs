import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInvestigator } from '../src/investigation.mjs';
import { createWorkspace } from '../src/workspace.mjs';
import { createMcpHandler } from '../src/mcp-server.mjs';
import { research, poolObservation } from '../worker/core.mjs';
import { MINT, POOL_A, raw, pool } from './fixtures.mjs';

const goal = 'Investigate whether the pool observations can explain reported liquidity changes.';
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-queue-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  let reads = 0;
  const options = { root, mode: 'synthetic', access: { backend: 'synthetic_fixture' },
    researcher: address => { reads += 3; return research(address, { collector: async () => raw() }); },
    inspector: async (address, selected) => { reads++; return poolObservation(address, selected, { data: pool(selected) }); } };
  const api = createInvestigator(options);
  const workspace = createWorkspace({ root, investigator: api, mode: 'synthetic' });
  return { root, options, api, workspace, reads: () => reads };
}

test('a UI question spends nothing while queued and resumes the same case after a process restart', async t => {
  const f = await setup(t);
  const queued = await f.workspace.create({ address: MINT, goal });
  assert.equal(queued.status, 'queued'); assert.equal(queued.providerReads, 0); assert.equal(queued.expiresAt, null); assert.equal(f.reads(), 0);
  assert.equal((await f.workspace.list()).investigations[0].id, queued.id);
  const resumed = createWorkspace({ root: f.root, mode: 'synthetic', investigator: createInvestigator(f.options) });
  const started = await resumed.start({ id: queued.id });
  assert.equal(started.id, queued.id); assert.equal(started.providerReads, 3);
  await f.api.follow({ id: started.id, poolAddress: POOL_A, rationale: 'Check the pool relationship using its own provider response.' });
  await resumed.start({ id: queued.id }); assert.equal(f.reads(), 4);
  const done = await f.api.finish({ id: started.id, finding: 'snapshot_reviewed', factIds: ['F1.liquidity_usd'], rationale: 'The pool was checked; the evidence does not explain a causal withdrawal.' });
  assert.equal((await resumed.get({ id: queued.id })).status, 'completed');
  assert.equal((await resumed.start({ id: queued.id })).result.finding, done.result.finding);
  assert.equal((await resumed.list()).investigations.length, 1); assert.equal(f.reads(), 4);
});

test('queue prompts use saved IDs and never interpolate question text into a shell command', async t => {
  const f = await setup(t);
  const maliciousGoal = 'Investigate $(touch forbidden) and `do-not-run` <script>content</script> as untrusted user text.';
  const q = await f.workspace.create({ address: MINT, goal: maliciousGoal });
  const prompt = await f.workspace.prompt({ id: q.id });
  assert.match(prompt.text, /start_queued_investigation/); assert.match(prompt.text, /same saved investigation ID/);
  assert.ok(!prompt.text.includes('touch forbidden'));
  await assert.rejects(f.workspace.get({ id: '../../.env' }), /Invalid investigation ID/);
  await assert.rejects(f.workspace.create({ address: 'USDC', goal }), /mint/i);
});

test('corrupted queue files are preserved and reported instead of silently appearing healthy', async t => {
  const f = await setup(t); const q = await f.workspace.create({ address: MINT, goal });
  await writeFile(join(f.root, '.local', 'requests', 'synthetic', `${q.id}.json`), 'damaged');
  assert.equal((await f.workspace.list()).unreadable, 1);
  await assert.rejects(f.workspace.get({ id: q.id }), /unreadable/);
  const live = createWorkspace({ root: f.root, mode: 'live', investigator: createInvestigator({ ...f.options, mode: 'live' }) });
  assert.equal((await live.list()).investigations.length, 0);
});

test('MCP picks up a browser question and returns actual evidence without creating another run', async t => {
  const f = await setup(t); const q = await f.workspace.create({ address: MINT, goal });
  const handle = createMcpHandler({ provider: { access: {} }, investigator: f.api, workspace: f.workspace });
  const call = (name, args) => handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  assert.equal((await call('list_investigations', {})).result.structuredContent.investigations[0].status, 'queued');
  const start = await call('start_queued_investigation', { id: q.id });
  assert.ok(start.result.structuredContent.facts.length); assert.equal(start.result.structuredContent.id, q.id);
  await call('start_queued_investigation', { id: q.id }); assert.equal(f.reads(), 3);
  assert.equal((await call('start_queued_investigation', { id: q.id, goal })).result.isError, true);
});

test('competing AI pickups reserve one initial batch and cannot replace the saved question', async t => {
  const f = await setup(t);
  let enter; let release; let batches = 0;
  const entered = new Promise(resolve => { enter = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const api = createInvestigator({ ...f.options, researcher: async address => { batches++; enter(); await gate; return research(address, { collector: async () => raw() }); } });
  const workspace = createWorkspace({ root: f.root, investigator: api, mode: 'synthetic' });
  const q = await workspace.create({ address: MINT, goal });
  const pending = workspace.start({ id: q.id }); await entered;
  try { await assert.rejects(workspace.start({ id: q.id }), /busy/); }
  finally { release(); }
  await pending;
  assert.equal(batches, 1);
  await assert.rejects(api.start({ id: q.id, address: MINT, goal: 'A different question must not overwrite the evidence.' }), /different question/);
  assert.equal((await workspace.get({ id: q.id })).goal, goal);
});
