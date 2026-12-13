import test from 'node:test';
import assert from 'node:assert/strict';
import { migrationStatus } from '../web/explorer.js';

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
