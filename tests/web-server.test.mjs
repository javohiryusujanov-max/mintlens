import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { createInvestigator } from '../src/investigation.mjs';
import { createWorkspace } from '../src/workspace.mjs';
import { createWebServer } from '../src/web-server.mjs';
import { research, poolObservation } from '../worker/core.mjs';
import { MINT, POOL_A, raw } from './fixtures.mjs';
import { supportedPool, event, WINDOW } from './event-fixtures.mjs';

const goal = 'Inspect the available liquidity evidence and explain the missing causal information.';
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-web-'));
  let reads = 0;
  const evidence = raw(); evidence.pools.payload.data = [supportedPool()];
  const access = { backend: 'synthetic_fixture', liquidityEventsConfigured: true };
  const investigator = createInvestigator({ root, mode: 'synthetic', access,
    researcher: address => { reads += 3; return research(address, { collector: async () => evidence }); },
    inspector: async address => { reads++; return poolObservation(address, POOL_A, { data: supportedPool() }); },
    eventsPage: async () => { reads++; return { data: [event()], meta: { next_cursor: null } }; } });
  const workspace = createWorkspace({ root, investigator, mode: 'synthetic' });
  const server = createWebServer({ root, investigator, workspace, access, mode: 'synthetic' });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => { await new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }); await rm(root, { recursive: true, force: true }); });
  const get = path => fetch(url + path);
  const initial = await (await get('/api/workspace')).json();
  const post = (path, body, headers = {}) => fetch(url + path, { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json', 'X-MintLens-Token': initial.csrfToken, ...headers }, body: JSON.stringify(body) });
  return { url, get, post, workspace, investigator, reads: () => reads };
}

test('HTTP queue, host-AI actions and memo view share durable state; refresh spends no reads', async t => {
  const f = await setup(t);
  assert.equal((await f.get('/')).status, 200);
  const created = await f.post('/api/investigations', { address: MINT, goal }); assert.equal(created.status, 201);
  const q = await created.json(); assert.equal(q.status, 'queued'); assert.equal(f.reads(), 0);
  const prompt = await (await f.get(`/api/investigations/${q.id}/prompt`)).json(); assert.match(prompt.text, /scripts\/requests.mjs start/);
  assert.equal((await f.get(`/api/investigations/${q.id}/memo`)).status, 409);
  await f.workspace.start({ id: q.id });
  await f.investigator.follow({ id: q.id, poolAddress: POOL_A, rationale: 'Verify the selected pool independently of the first-page sample.' });
  await f.investigator.finish({ id: q.id, finding: 'snapshot_reviewed', factIds: ['F1.liquidity_usd'], rationale: 'The pool relationship was verified, while the reason for changes remains unresolved.' });
  const view = await (await f.get(`/api/investigations/${q.id}`)).json();
  assert.equal(view.status, 'completed'); assert.ok(!JSON.stringify(view).includes('memoPath'));
  assert.equal((await (await f.get(view.result.memoUrl)).text()).includes('Causal status: unresolved'), true);
  await f.get('/api/workspace'); await f.get(`/api/investigations/${q.id}`); assert.equal(f.reads(), 4);
});

test('local API rejects cross-origin changes, DNS rebinding, unknown fields and private-file routes', async t => {
  const f = await setup(t);
  for (const headers of [{ Origin: 'https://example.com' }, { 'X-MintLens-Token': '' }, { 'X-MintLens-Token': 'é'.repeat(64) }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.equal((await f.post('/api/investigations', { address: MINT, goal }, headers)).status, 403);
  }
  const rebound = await new Promise((resolve, reject) => {
    const req = httpRequest(f.url + '/api/workspace', { headers: { Host: 'attacker.example' } }, response => { response.resume(); resolve(response.statusCode); });
    req.on('error', reject); req.end();
  });
  assert.equal(rebound, 403);
  for (const path of ['/.env', '/src/provider.mjs', '/.local/incidents-live.json', '/api/investigations/../../.env', '/api/workspace?file=.env']) assert.equal((await f.get(path)).status, 404);
  assert.equal((await f.post('/api/investigations', { address: MINT, goal, command: 'unexpected' })).status, 400);
  assert.equal((await f.post('/api/investigations', { address: 'bad mint', goal })).status, 400);
  assert.equal(f.reads(), 0);
});

test('opening a static workspace link from another site does not expose private API data', async t => {
  const f = await setup(t);
  for (const site of ['cross-site', 'same-site']) {
    for (const path of ['/', '/app.js', '/styles.css']) assert.equal((await fetch(f.url + path, { headers: { 'Sec-Fetch-Site': site } })).status, 200);
    assert.equal((await fetch(f.url + '/api/workspace', { headers: { 'Sec-Fetch-Site': site } })).status, 403);
    assert.equal((await f.post('/api/investigations', { address: MINT, goal }, { 'Sec-Fetch-Site': site })).status, 403);
  }
  assert.equal((await fetch(f.url + '/', { headers: { Origin: 'https://attacker.example' } })).status, 403);
  assert.equal(f.reads(), 0);
});

test('HTTP incident reviews require the current revision and do not claim pool recovery', async t => {
  const f = await setup(t); const q = await f.workspace.create({ address: MINT, goal });
  await f.workspace.start({ id: q.id });
  await f.investigator.follow({ id: q.id, poolAddress: POOL_A, rationale: 'Verify this pool before reviewing provider event records.' });
  await f.investigator.events({ id: q.id, poolAddress: POOL_A, rationale: 'Check the explicitly historical interval for provider-reported removals.', ...{ since: WINDOW.since, until: WINDOW.until } });
  const incident = (await (await f.get('/api/workspace')).json()).incidents.incidents[0];
  const body = { status: 'acknowledged', expectedRevision: incident.revision, note: 'Synthetic review: the provider record was inspected, and the cause remains unresolved.' };
  const updated = await f.post(`/api/incidents/${incident.id}/review`, body); assert.equal(updated.status, 200);
  const review = await updated.json(); assert.equal(review.status, 'acknowledged'); assert.match(review.limitation, /local review only/);
  assert.equal((await f.post(`/api/incidents/${incident.id}/review`, { ...body, status: 'resolved' })).status, 409);
});
