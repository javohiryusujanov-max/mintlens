import test from 'node:test';
import assert from 'node:assert/strict';
import { decimalQuantity, liquidityWindow, normalizeLiquidityEvents } from '../src/liquidity-events.mjs';
import { OTHER_MINT } from './fixtures.mjs';
import { WINDOW, observation, event, page } from './event-fixtures.mjs';

test('event quantities retain exact decimals and support scientific notation', () => {
  assert.equal(decimalQuantity('9007199254740993.0001'), '9007199254740993.0001');
  assert.equal(decimalQuantity('001.2000'), '1.2');
  assert.equal(decimalQuantity('1e-9'), '0.000000001');
  assert.equal(decimalQuantity('-1'), null);
  assert.equal(decimalQuantity('NaN'), null);
  assert.throws(() => liquidityWindow('1', '2'), /ordered/);
});

test('overlapping pages count unique events and preserve source references', async () => {
  const removal = event(); const addition = event('two', 'add');
  const result = await normalizeLiquidityEvents({ observation: observation(), window: WINDOW,
    pages: [page([removal], 'next'), page([removal, addition], null, 'L1P2')], paginationComplete: true });
  assert.equal(result.summary.removals, 1); assert.equal(result.summary.additions, 1);
  assert.equal(result.summary.combinedRemovalUsd, 1000);
  assert.equal(result.coverage.duplicates, 1); assert.equal(result.coverage.complete, true);
  assert.equal(result.events[0].baseAmount, '9007199254740993.0001');
  assert.equal(result.events[0].refs.length, 2);
});

test('wrong pairs, invalid signatures, bad dates and negative quantities supply no facts', async () => {
  const records = [event('pair'), event('signature'), event('date'), event('quantity')];
  records[0].attributes.base_token_address = OTHER_MINT;
  records[1].attributes.tx_hash = 'invalid'; records[2].attributes.block_timestamp = '1'; records[3].attributes.base_token_amount = '-1';
  const result = await normalizeLiquidityEvents({ observation: observation(), window: WINDOW, pages: [page(records)], paginationComplete: true });
  assert.equal(result.events.length, 0); assert.equal(result.coverage.invalidRecords, 4); assert.equal(result.coverage.complete, false);
});

test('conflicting duplicates are excluded; a valid empty response is distinct from partial coverage', async () => {
  const changed = event(); changed.attributes.quote_token_amount = '11';
  const conflict = await normalizeLiquidityEvents({ observation: observation(), window: WINDOW, pages: [page([event(), changed])], paginationComplete: true });
  assert.equal(conflict.events.length, 0); assert.equal(conflict.coverage.conflicts, 1); assert.equal(conflict.status, 'partial');
  const empty = await normalizeLiquidityEvents({ observation: observation(), window: WINDOW, pages: [page([])], paginationComplete: true });
  assert.equal(empty.status, 'available'); assert.equal(empty.summary.removals, 0);
  const partial = await normalizeLiquidityEvents({ observation: observation(), window: WINDOW, pages: [page([], 'more')], paginationComplete: false, failure: 'page_limit' });
  assert.equal(partial.coverage.complete, false); assert.equal(partial.status, 'partial');
});

test('historical events outside the chosen interval do not become current incidents', async () => {
  const result = await normalizeLiquidityEvents({ observation: observation(), window: { since: '2026-12-06T00:00:00Z', until: '2026-12-07T00:00:00Z' }, pages: [page([event()])], paginationComplete: true });
  assert.equal(result.events.length, 0); assert.equal(result.coverage.outsideWindow, 1);
});

test('no retrieved page cannot become a valid zero-event observation', async () => {
  await assert.rejects(normalizeLiquidityEvents({ observation: observation(), window: WINDOW, pages: [], paginationComplete: true }), /retrieved event pages/);
});

test('the same event fingerprint is independent of which pool token was investigated', async () => {
  const args = { window: WINDOW, pages: [page([event()])], paginationComplete: true };
  const base = await normalizeLiquidityEvents({ ...args, observation: observation() });
  const quote = await normalizeLiquidityEvents({ ...args, observation: observation(OTHER_MINT) });
  assert.equal(base.events[0].fingerprint, quote.events[0].fingerprint);
});
