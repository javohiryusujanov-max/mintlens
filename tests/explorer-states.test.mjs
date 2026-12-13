import test from 'node:test';
import assert from 'node:assert/strict';
import { migrationStatus, buildEvidenceBrief, evidenceBriefText } from '../web/explorer.js';

test('migration presentation distinguishes an unrun check from unavailable RPC history', () => {
  assert.equal(migrationStatus().label, 'Not checked');
  const result = migrationStatus({ verification: { status: 'not_found', instructionVerified: false } });
  assert.equal(result.label, 'RPC history unavailable');
  assert.equal(result.verified, false);
  assert.match(result.note, /remains unverified/);
});
test('a successful transaction or a provider migration report cannot become a verified verdict', () => {
  assert.equal(migrationStatus({ verification: { status: 'transaction_confirmed', instructionVerified: false } }).verified, false);
  assert.equal(migrationStatus({ observation: { records: [{ signature: 'synthetic-provider-reference' }] } }).label, 'Reported · needs verification');
  assert.equal(migrationStatus({ verification: { status: 'instruction_observed', instructionVerified: true } }).verified, true);
});
test('a verification retry has a pending state instead of presenting the previous verdict as current', () => {
  const result = migrationStatus({ pending: true, verification: { status: 'instruction_observed', instructionVerified: true } });
  assert.equal(result.label, 'Checking transaction');
  assert.equal(result.verified, false);
});
test('an empty prospective migration window stays distinct from historical verification', () => {
  const result = migrationStatus({ observation: { status: 'available', records: [] } });
  assert.equal(result.label, 'No new report in window');
  assert.equal(result.verified, false);
  assert.match(result.note, /cannot rule out an earlier migration/);
  assert.equal(migrationStatus({ error: 'HTTP request unavailable' }).label, 'Check unavailable');
});

const briefReport = (liquidity = null) => ({ completedAt: '2026-12-12T12:00:00.000Z', facts: { address: 'synthetic-mint', pools: [{ address: 'synthetic-pool' }], poolCount: 1, sampledLiquidityUsd: liquidity }, sources: [{ id: 'E3', status: 'available', observedAt: '2026-12-12T11:59:59.000Z', sha256: 'synthetic-hash' }] });
test('evidence brief distinguishes missing liquidity, observed zero, and tiny positive balances', () => {
  assert.match(buildEvidenceBrief(briefReport()).unresolved[0].text, /missing data is not zero/);
  assert.match(buildEvidenceBrief(briefReport(0)).observations[0].text, /\$0.00 reported/);
  assert.match(buildEvidenceBrief(briefReport(.000001)).observations[0].text, /\$0.000001 reported/);
  assert.match(buildEvidenceBrief(briefReport(1e-12)).observations[0].text, /1.0000e-12 USD reported/);
});
test('evidence brief requires matching mint, pool, and successful transaction for a migration observation', () => {
  const report = briefReport(10), verification = { instructionVerified: true, transactionSucceeded: true, instructions: [{ mint: 'other-mint', poolAddress: 'synthetic-pool' }] };
  const verified = value => buildEvidenceBrief(report, { verification: value }).observations.some(row => row.text.includes('successful Pump.fun'));
  assert.equal(verified(verification), false);
  verification.instructions[0].mint = 'synthetic-mint';
  assert.equal(verified(verification), true);
  assert.equal(verified({ ...verification, transactionSucceeded: false }), false);
  assert.equal(verified({ ...verification, instructions: [{ mint: 'synthetic-mint', poolAddress: 'other-pool' }] }), false);
});
test('evidence brief never turns absent authorities into revocation or active controls into fraud', () => {
  assert.match(buildEvidenceBrief(briefReport()).unresolved.find(row => /authority/.test(row.text)).text, /unavailable/);
  const context = { account: { status: 'available', address: 'synthetic-mint', mintAuthority: 'active', freezeAuthority: 'active' } };
  assert.match(buildEvidenceBrief(briefReport(), { context }).observations[0].text, /Issuer controls alone do not establish fraud/);
  context.account.address = 'other-mint';
  assert.equal(buildEvidenceBrief(briefReport(), { context }).observations.length, 0);
});
test('evidence brief separates unavailable quote reads from definitive no-route responses', () => {
  const quotes = { rows: [{ usd: 100, status: 'available', outputMint: 'synthetic-mint' }, { usd: 500, status: 'no_route' }, { usd: 2500, status: 'unavailable' }] };
  const brief = buildEvidenceBrief(briefReport(), { quotes });
  assert.match(brief.observations[0].text, /1\/4 indicative/);
  assert.match(brief.unresolved.at(-1).text, /1 sizes returned no route; 2 are pending or unavailable/);
  quotes.rows[0].outputMint = 'other-mint';
  assert.equal(buildEvidenceBrief(briefReport(), { quotes }).observations.length, 0);
});
test('copied evidence brief preserves original cached timestamps and limits receipt fields', () => {
  const report = briefReport(10); report.sources[0].headers = { authorization: 'DO-NOT-COPY' };
  const brief = buildEvidenceBrief(report, { cache: { hit: true, stale: true }, context: { account: { source: { id: 'R1', capturedAt: '2026-12-12T12:01:00.000Z', secret: 'DO-NOT-COPY' } } } });
  const text = evidenceBriefText(brief);
  assert.match(text, /2026-12-12T12:00:00.000Z · Cached snapshot/);
  assert.match(text, /E3: 2026-12-12T11:59:59.000Z/);
  assert.match(text, /R1: 2026-12-12T12:01:00.000Z/);
  assert.doesNotMatch(text + JSON.stringify(brief), /DO-NOT-COPY/);
  assert.match(text, /not an AI investigation or a safety rating/);
});
