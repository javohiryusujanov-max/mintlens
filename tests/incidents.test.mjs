import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createIncidentStore } from '../src/incidents.mjs';
import { normalizeLiquidityEvents } from '../src/liquidity-events.mjs';
import { POOL_B, OTHER_MINT } from './fixtures.mjs';
import { WINDOW, observation, event, page } from './event-fixtures.mjs';

async function setup(t) { const root = await mkdtemp(join(tmpdir(), 'mintlens-incidents-')); t.after(() => rm(root, { recursive: true, force: true })); return { root, store: createIncidentStore({ root, mode: 'synthetic' }) }; }
const normalize = (items, pool) => normalizeLiquidityEvents({ observation: observation(undefined, pool), window: WINDOW, pages: [page(items)], paginationComplete: true });
const note = 'Reviewed this provider-reported event and recorded the local workflow outcome.';

test('restart and repeated observations preserve one incident and its review status', async t => {
  const { root, store } = await setup(t); const report = await normalize([event()]);
  const first = await store.ingest(report, 'first'); assert.equal(first.created.length, 1);
  const restarted = createIncidentStore({ root, mode: 'synthetic' });
  const again = await restarted.ingest(report, 'second'); assert.equal(again.created.length, 0); assert.equal(again.duplicates, 1);
  const incident = (await restarted.list())[0]; assert.equal(incident.historicalAtFirstObservation, true);
  const reviewed = await restarted.update({ id: incident.id, status: 'acknowledged', expectedRevision: 1, note });
  await restarted.ingest(report, 'third'); assert.equal((await restarted.list())[0].status, 'acknowledged');
  await restarted.update({ id: incident.id, status: 'resolved', expectedRevision: reviewed.revision, note });
  await restarted.ingest(report, 'fourth'); assert.equal((await restarted.list())[0].status, 'resolved');
  await assert.rejects(restarted.update({ id: incident.id, status: 'acknowledged', expectedRevision: 1, note }), /changed/);
});

test('one transaction groups distinct removal events; different pools remain separate', async t => {
  const { store } = await setup(t);
  await store.ingest(await normalize([event('one'), event('two')]), 'first');
  let incidents = await store.list(); assert.equal(incidents.length, 1); assert.equal(incidents[0].events.length, 2);
  await store.ingest(await normalize([event('one')], POOL_B), 'second');
  incidents = await store.list(); assert.equal(incidents.length, 2);
});

test('changed provider evidence creates review work once instead of duplicate incidents', async t => {
  const { store } = await setup(t); await store.ingest(await normalize([event()]), 'first');
  const changed = event(); changed.attributes.quote_token_amount = '11'; const report = await normalize([changed]);
  const update = await store.ingest(report, 'second'); assert.equal(update.created.length, 0); assert.equal(update.conflicts, 1);
  const incident = (await store.list())[0]; assert.equal(incident.status, 'needs_review');
  const again = await store.ingest(report, 'third'); assert.equal(again.conflicts, 0); assert.equal((await store.list())[0].revision, incident.revision);
});

test('new evidence in a reviewed transaction reopens review while additions create no removal incident', async t => {
  const { store } = await setup(t); const first = await store.ingest(await normalize([event()]), 'first');
  await store.update({ id: first.created[0], status: 'resolved', expectedRevision: 1, note });
  await store.ingest(await normalize([event('two')]), 'second');
  assert.equal((await store.list())[0].status, 'needs_review');
  const other = await store.ingest(await normalize([event('addition', 'add')], POOL_B), 'third');
  assert.equal(other.created.length, 0); assert.equal((await store.list()).length, 1);
});

test('watching both tokens of the same pool does not create a conflict or duplicate incident', async t => {
  const { store } = await setup(t);
  await store.ingest(await normalize([event()]), 'base-watch');
  const quote = await normalizeLiquidityEvents({ observation: observation(OTHER_MINT), window: WINDOW, pages: [page([event()])], paginationComplete: true });
  const repeated = await store.ingest(quote, 'quote-watch');
  assert.equal(repeated.duplicates, 1); assert.equal(repeated.conflicts, 0); assert.equal(repeated.created.length, 0);
  assert.equal((await store.list())[0].watchedMints.length, 2);
});
