import { PUMP_LAYOUT } from '../src/solana-verification.mjs';
import { MINT, OTHER_MINT, POOL_A } from './fixtures.mjs';
import { TX } from './event-fixtures.mjs';

// Synthetic compiled transactions; never presented as live chain evidence.
const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function base58(bytes) {
  let integer = BigInt('0x' + Buffer.from(bytes).toString('hex')); let result = '';
  while (integer) { result = alphabet[Number(integer % 58n)] + result; integer /= 58n; }
  for (const b of bytes) { if (b) break; result = '1' + result; } return result;
}
export function transactionFixture({ kind = 'removal', inner = false, logs = null } = {}) {
  const migration = kind === 'migration' || kind === 'migration_v2', v2 = kind === 'migration_v2';
  const keys = [POOL_A, OTHER_MINT, OTHER_MINT, MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, OTHER_MINT, PUMP_LAYOUT.amm];
  let data = Buffer.alloc(32); Buffer.from(PUMP_LAYOUT.withdraw).copy(data); data.writeBigUInt64LE(10n, 8); data.writeBigUInt64LE(5n, 16);
  if (migration) {
    keys.length = 0;
    keys.push(...Array(v2 ? 27 : 25).fill(OTHER_MINT)); keys[2] = MINT; keys[v2 ? 9 : 8] = PUMP_LAYOUT.amm; keys[v2 ? 10 : 9] = POOL_A; keys[v2 ? 26 : 23] = PUMP_LAYOUT.bonding;
    data = Buffer.from(v2 ? PUMP_LAYOUT.migrateV2 : PUMP_LAYOUT.migrate);
  }
  const program = migration ? PUMP_LAYOUT.bonding : PUMP_LAYOUT.amm;
  const programIdIndex = keys.indexOf(program);
  const instruction = { programIdIndex, accounts: keys.map((_, i) => i), data: base58(data), ...(inner ? { stackHeight: 2 } : {}) };
  const wrapper = '11111111111111111111111111111111'; keys.push(wrapper);
  return { payload: { jsonrpc: '2.0', id: 1, result: { slot: 100, blockTime: 1792144800,
    transaction: { signatures: [TX], message: { accountKeys: keys, instructions: inner ? [{ programIdIndex: keys.length - 1, accounts: [], data: '1' }] : [instruction] } },
    meta: { err: null, innerInstructions: inner ? [{ index: 0, instructions: [instruction] }] : [], logMessages: logs, loadedAddresses: { writable: [], readonly: [] } } } },
    capturedAt: '2026-12-09T10:00:00.000Z', source: { name: 'Synthetic RPC fixture', endpoint: 'synthetic:getTransaction', url: `https://explorer.solana.com/tx/${TX}` } };
}
