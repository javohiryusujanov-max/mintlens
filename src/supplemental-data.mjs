// Read-only, keyless sources. No arbitrary URLs, credentials, retries or trade methods.
import { mintAddress } from '../worker/core.mjs';
import { transactionSignature } from './liquidity-events.mjs';

export const RPC_ENDPOINTS = Object.freeze({ publicnode: 'https://solana-rpc.publicnode.com', solana: 'https://api.mainnet-beta.solana.com' });
export async function boundedJson(url, options = {}, fetcher = fetch) {
  let response;
  try { response = await fetcher(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) }); }
  catch { throw new Error('The read-only source could not be reached.'); }
  if (!response.ok) {
    await response.body?.cancel();
    const error = new Error(`The read-only source returned HTTP ${response.status}.`); error.status = response.status; throw error;
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('The read-only source returned an empty response.');
  const chunks = []; let size = 0;
  try {
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength;
      if (size > 2 * 1024 * 1024) { await reader.cancel(); throw new Error('Response limit'); } chunks.push(value); }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch { throw new Error('The read-only source returned invalid or oversized JSON.'); }
}

export function createTransactionReader({ provider = 'publicnode', fetcher = fetch, now = Date.now } = {}) {
  if (!Object.hasOwn(RPC_ENDPOINTS, provider)) throw new Error('SOLANA_RPC_PROVIDER must be publicnode or solana.');
  const endpoint = RPC_ENDPOINTS[provider];
  return async signature => {
    if (!transactionSignature(signature)) throw new Error('Invalid transaction signature.');
    const payload = await boundedJson(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [signature,
        { encoding: 'json', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }] }) }, fetcher);
    if (payload?.jsonrpc !== '2.0' || payload.id !== 1 || Object.hasOwn(payload, 'error') || !Object.hasOwn(payload, 'result')) throw new Error('The RPC did not return a valid transaction response.');
    return { payload, capturedAt: new Date(now()).toISOString(), source: { name: 'Solana transaction RPC', provider,
      endpoint: `${endpoint} · getTransaction (confirmed, json, transaction version <= 0)`, url: `https://explorer.solana.com/tx/${signature}` } };
  };
}

export function createPromotionReader({ fetcher = fetch, now = Date.now } = {}) {
  return async address => {
    mintAddress(address);
    const endpoint = `https://api.dexscreener.com/orders/v1/solana/${address}`;
    return { payload: await boundedJson(endpoint, { headers: { accept: 'application/json' } }, fetcher), capturedAt: new Date(now()).toISOString(),
      source: { name: 'DEX Screener promotion orders', provider: 'dexscreener', endpoint, url: `https://dexscreener.com/solana/${address}` } };
  };
}
