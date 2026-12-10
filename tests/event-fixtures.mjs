// Explicit synthetic data. These signatures are structural fixtures, not real transactions.
import { pool, MINT, OTHER_MINT, POOL_A } from './fixtures.mjs';
import { poolObservation } from '../worker/core.mjs';
export const WINDOW = { since: '2026-10-16T00:00:00Z', until: '2026-10-17T00:00:00Z' };
export const TX = '2'.repeat(88);
export function supportedPool(poolAddress = POOL_A, dex = 'pumpswap') {
  const item = pool(poolAddress); item.relationships.dex.data.id = dex; return item;
}
export function observation(mint = MINT, poolAddress = POOL_A) { return poolObservation(mint, poolAddress, { data: supportedPool(poolAddress) }); }
export function event(id = 'one', kind = 'remove') {
  return { id: `solana_synthetic_${id}`, type: 'liquidity_event', attributes: { block_number: 100, tx_hash: TX,
    tx_from_address: OTHER_MINT, block_timestamp: '2026-10-16T10:00:00Z', kind,
    base_token_address: MINT, quote_token_address: OTHER_MINT,
    base_token_amount: '9007199254740993.0001', quote_token_amount: '10.00', volume_in_usd: '1000.00' } };
}
export function page(items, cursor = null, sourceId = 'L1P1') { return { sourceId, capturedAt: new Date().toISOString(), payload: { data: items, meta: { next_cursor: cursor } } }; }
