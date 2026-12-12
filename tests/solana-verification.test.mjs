import test from 'node:test';
import assert from 'node:assert/strict';
import { PUMP_LAYOUT, verifyTransaction } from '../src/solana-verification.mjs';
import { MINT, OTHER_MINT, POOL_A } from './fixtures.mjs';
import { TX } from './event-fixtures.mjs';

import { transactionFixture } from './solana-fixtures.mjs';

const reference = kind => ({ signature: TX, mint: MINT, kind, ...(kind === 'removal' ? { dex: 'pumpswap', poolAddress: POOL_A, baseToken: MINT, quoteToken: OTHER_MINT, slot: 100 } : {}) });
const check = (response, kind = 'removal', overrides = {}) => verifyTransaction({ response, reference: { ...reference(kind), ...overrides }, sourceId: 'R1' });

test('a matching successful top-level withdraw is decoded without calling minimum outputs actual transfers', async () => {
  const result = await check(transactionFixture());
  assert.equal(result.status, 'instruction_observed'); assert.equal(result.instructionVerified, true);
  assert.equal(result.instructions[0].lpTokenInputRaw, '10'); assert.equal(result.instructions[0].minimumBaseOutputRaw, '5');
  assert.equal(result.instructions[0].actualBaseOutput, undefined);
});
test('a successful Pump.fun migrate identifies the exact mint and destination pool', async () => {
  const result = await check(transactionFixture({ kind: 'migration' }), 'migration');
  assert.equal(result.instructionVerified, true); assert.equal(result.instructions[0].poolAddress, POOL_A);
  assert.equal((await check(transactionFixture({ kind: 'migration' }), 'migration', { mint: OTHER_MINT })).instructionVerified, false);
});
test('missing, failed and mismatched transactions never become verified operations', async () => {
  const missing = transactionFixture(); missing.payload.result = null;
  assert.equal((await check(missing)).status, 'not_found');
  const failed = transactionFixture(); failed.payload.result.meta.err = { InstructionError: [0, 'Custom'] };
  assert.equal((await check(failed)).status, 'transaction_failed');
  const wrong = transactionFixture(); wrong.payload.result.transaction.signatures = ['3'.repeat(88)];
  assert.equal((await check(wrong)).status, 'identity_mismatch');
  assert.equal((await check(transactionFixture(), 'removal', { slot: 101 })).status, 'conflict');
  assert.equal((await check(transactionFixture(), 'removal', { baseToken: OTHER_MINT })).instructionVerified, false);
});
test('CPI success needs a complete matching execution trace and successful ancestors', async () => {
  const wrapper = '11111111111111111111111111111111'; const p = PUMP_LAYOUT.amm;
  const logs = [`Program ${wrapper} invoke [1]`, `Program ${p} invoke [2]`, `Program ${p} success`, `Program ${wrapper} success`];
  assert.equal((await check(transactionFixture({ inner: true, logs }))).instructionVerified, true);
  assert.equal((await check(transactionFixture({ inner: true }))).instructionVerified, false);
  assert.equal((await check(transactionFixture({ inner: true, logs: logs.slice(0, 3) }))).instructionVerified, false);
  const failedLogs = [...logs]; failedLogs[2] = `Program ${p} failed: custom error`;
  assert.equal((await check(transactionFixture({ inner: true, logs: failedLogs }))).instructionVerified, false);
  // A wrapper can catch a failed descendant. Its earlier successful child is rolled back.
  const parent = OTHER_MINT;
  const rolledBack = [`Program ${wrapper} invoke [1]`, `Program ${parent} invoke [2]`, `Program ${p} invoke [3]`, `Program ${p} success`, `Program ${parent} failed: rollback`, `Program ${wrapper} success`];
  const response = transactionFixture({ inner: true, logs: rolledBack }); response.payload.result.meta.innerInstructions[0].instructions[0].stackHeight = 3;
  assert.equal((await check(response)).instructionVerified, false);
});
test('versioned address-table keys are resolved and malformed indexes do not invent a match', async () => {
  const response = transactionFixture(); const r = response.payload.result;
  const wrapper = r.transaction.message.accountKeys.pop();
  r.meta.loadedAddresses.writable = [r.transaction.message.accountKeys.pop(), wrapper];
  assert.equal((await check(response)).instructionVerified, true);
  r.transaction.message.instructions[0].accounts[0] = 9999;
  assert.equal((await check(response)).instructionVerified, false);
});

test('migrate_v2 uses its own pinned account indexes and never promotes a wrong mint, destination or unproven CPI', async () => {
  const response = transactionFixture({kind:'migration_v2'});
  const result=await check(response,'migration'); assert.equal(result.instructionVerified,true); assert.equal(result.instructions[0].kind,'migrate_v2'); assert.equal(result.instructions[0].poolAddress,POOL_A);
  assert.equal((await check(response,'migration',{mint:OTHER_MINT})).instructionVerified,false);
  const wrong=response.payload.result.transaction.message.instructions[0]; wrong.accounts[9]=wrong.accounts[3];
  assert.equal((await check(response,'migration')).instructionVerified,false);
  assert.equal((await check(transactionFixture({kind:'migration_v2',inner:true}),'migration')).instructionVerified,false);
  const short=transactionFixture({kind:'migration_v2'});short.payload.result.transaction.message.instructions[0].accounts.pop();
  assert.equal((await check(short,'migration')).instructionVerified,false);
});
