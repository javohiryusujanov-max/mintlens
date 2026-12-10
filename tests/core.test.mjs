import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, mintAddress, evaluate, compareReports, research, markdownReport, poolObservation } from '../worker/core.mjs';
import { MINT, OTHER_MINT, POOL_A, POOL_B, raw, pool, comparisonReport } from './fixtures.mjs';

test('mint resolution rejects symbols, whitespace and incorrect byte lengths', () => {
  assert.equal(mintAddress(MINT), MINT);
  for (const input of ['USDC', ` ${MINT}`, '0'.repeat(32), '1'.repeat(33), null]) assert.throws(() => mintAddress(input));
});

test('quote-side token pricing uses the investigated mint and preserves unknown market cap', () => {
  const evidence = raw(); evidence.pools.payload.data = [pool(POOL_A, null, true)];
  const facts = normalize(MINT, evidence);
  assert.equal(facts.pools[0].priceUsd, 1);
  assert.equal(facts.marketCapUsd, null);
  assert.equal(facts.fdvUsd, 1000000);
  assert.equal(facts.sampledLiquidityUsd, null);
});

test('unrelated, mismatched-identity and duplicate pools cannot inflate a sample', () => {
  const evidence = raw();
  const unrelated = pool(POOL_B); unrelated.relationships.base_token.data.id = `solana_${OTHER_MINT}`;
  const mismatched = pool(POOL_B); mismatched.id = 'eth_wrong-network';
  evidence.pools.payload.data.push(pool(), unrelated, mismatched);
  const facts = normalize(MINT, evidence);
  assert.equal(facts.poolCount, 1);
  assert.equal(facts.sampledLiquidityUsd, 100000);
  assert.equal(facts.warnings.length, 3);
});

test('wrong token identity and malformed pool collections fail closed', () => {
  const evidence = raw(); evidence.market.payload.data.attributes.address = OTHER_MINT;
  assert.throws(() => normalize(MINT, evidence), /different mint/);
  const malformed = raw(); malformed.pools.payload.data = {};
  assert.throws(() => normalize(MINT, malformed), /malformed/);
});

test('stale holder concentration stays unknown; active authority is contextual', () => {
  const evidence = raw(); evidence.info.payload.data.attributes.holders.last_updated = '2020-01-01T00:00:00Z';
  const facts = normalize(MINT, evidence);
  assert.equal(facts.top10HolderPct, null);
  assert.equal(facts.reportedTop10HolderPct, 25);
  const checks = evaluate(facts);
  assert.equal(checks.find(check => check.id === 'holders').status, 'unknown');
  assert.equal(checks.find(check => check.id === 'mint').status, 'observed');
});

test('research marks injected fixtures synthetic and renders untrusted metadata as text', async () => {
  const evidence = raw(); evidence.info.payload.data.attributes.name = '<script>bad</script>\n[link](https://invalid.test)';
  const report = await research(MINT, { collector: async () => evidence });
  assert.equal(report.mode, 'synthetic');
  assert.equal(report.coverage.available, 3);
  const markdown = markdownReport(report);
  assert.ok(markdown.includes('Evidence mode: synthetic'));
  assert.ok(!markdown.includes('<script>'));
  assert.ok(!markdown.includes('[link](https://invalid.test)'));
  assert.match(markdown, /Data provided by \[CoinGecko\]/);
});

test('future or stale retrieval timestamps cannot pass as fresh research', async () => {
  for (const offset of [-3600000, 3600000]) {
    const evidence = raw(); evidence.market.observedAt = new Date(Date.now() + offset).toISOString();
    await assert.rejects(research(MINT, { collector: async () => evidence }), /stale or future/);
  }
});

test('a changed pool sample never becomes a false liquidity-drop comparison', () => {
  const before = comparisonReport('before', '2026-12-06T10:00:00Z', [{ address: POOL_A, liquidityUsd: 1000, priceUsd: 1 }]);
  const after = comparisonReport('after', '2026-12-06T10:15:00Z', [{ address: POOL_B, liquidityUsd: 100, priceUsd: 1 }]);
  const comparison = compareReports(before, after);
  assert.equal(comparison.sample.matchedPoolCount, 0);
  assert.equal(comparison.sample.matchedLiquidityUsd, null);
  assert.equal(comparison.sample.compositionChanged, true);
  assert.deepEqual(comparison.sample.removedPools, [POOL_A]);
  assert.deepEqual(comparison.sample.addedPools, [POOL_B]);
  assert.equal(comparison.changes.length, 0);
  assert.equal(comparison.cause, 'unresolved');
});

test('identical-pool deltas exclude missing data and preserve zero-baseline uncertainty', () => {
  const before = comparisonReport('before', '2026-12-06T10:00:00Z', [
    { address: POOL_A, liquidityUsd: 1000, priceUsd: 1 }, { address: POOL_B, liquidityUsd: null, priceUsd: 0 }]);
  const after = comparisonReport('after', '2026-12-06T10:15:00Z', [
    { address: POOL_A, liquidityUsd: 750, priceUsd: 0.9 }, { address: POOL_B, liquidityUsd: 0, priceUsd: 1 }]);
  const comparison = compareReports(before, after);
  assert.equal(comparison.sample.matchedLiquidityUsd.changePct, -25);
  assert.equal(comparison.sample.missingLiquidityCount, 1);
  assert.equal(comparison.poolChanges[1].tokenPriceUsd.changePct, null);
  assert.equal(comparison.cause, 'unresolved');
  after.facts.address = OTHER_MINT;
  assert.throws(() => compareReports(before, after), /same Solana mint/);
});

test('same-time or backwards observations cannot form a change', () => {
  const report = comparisonReport('before', '2026-12-06T10:00:00Z', []);
  assert.throws(() => compareReports(report, report), /newer/);
});

test('pool follow-up verifies both mint and pool identity', () => {
  const observation = poolObservation(MINT, POOL_A, { data: pool(POOL_A, '500', true) });
  assert.equal(observation.facts.tokenPriceUsd, 1);
  assert.equal(observation.facts.liquidityUsd, 500);
  assert.throws(() => poolObservation(MINT, POOL_B, { data: pool() }), /does not match/);
  const unrelated = pool(); unrelated.relationships.base_token.data.id = `solana_${OTHER_MINT}`;
  assert.throws(() => poolObservation(MINT, POOL_A, { data: unrelated }), /does not match/);
});
