// Synthetic observations only. Values are invented for integrity tests, not market facts.
import { PRESETS } from '../worker/core.mjs';
export const MINT = PRESETS[1].address;
export const OTHER_MINT = PRESETS[0].address;
export const POOL_A = 'G2h61aaxmS1QYGaR25BXDh8d9NHjfnE2Yh6WYTvZGXpP';
export const POOL_B = OTHER_MINT;

export function pool(address = POOL_A, liquidity = '100000', quote = false) {
  return { id: `solana_${address}`, type: 'pool', attributes: { address, name: 'Synthetic pool', reserve_in_usd: liquidity,
    base_token_price_usd: quote ? '100' : '1', quote_token_price_usd: quote ? '1' : '100', volume_usd: { h24: '1000' } },
    relationships: { base_token: { data: { id: `solana_${quote ? OTHER_MINT : MINT}` } },
      quote_token: { data: { id: `solana_${quote ? MINT : OTHER_MINT}` } }, dex: { data: { id: 'synthetic-dex' } } } };
}

export function raw() {
  const time = new Date().toISOString();
  return {
    info: { status: 'ok', observedAt: time, payload: { data: { attributes: { address: MINT, name: 'Synthetic token', symbol: 'TEST',
      holders: { count: 12, last_updated: time, distribution_percentage: { top_10: '25' } }, mint_authority: 'yes', freeze_authority: 'yes' } } } },
    market: { status: 'ok', observedAt: time, payload: { data: { attributes: { address: MINT, price_usd: '1', market_cap_usd: null, fdv_usd: '1000000' } } } },
    pools: { status: 'ok', observedAt: time, payload: { data: [pool()] } },
  };
}

export function comparisonReport(id, completedAt, pools) {
  return { id, network: 'solana', completedAt, checks: [], facts: { address: MINT, pools, priceUsd: null, top10HolderPct: null } };
}
