import { mintAddress, sha256 } from './core.mjs';
import { normalizePromotions } from '../src/promotion-context.mjs';
import { captureMigrations, normalizeMigrationCapture } from '../src/migration-observer.mjs';
import { verifyTransaction } from '../src/solana-verification.mjs';
import { verifyRaydiumPool } from '../src/raydium-verification.mjs';

export const PUBLIC_RPC = 'https://solana-rpc.publicnode.com';
export const MIGRATION_RPC_FALLBACK = 'https://api.mainnet-beta.solana.com';
const TOKEN_PROGRAMS = new Set(['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']);

// Browser and Node share these bounded, fixed, read-only requests. No key,
// model or sample-data fallback is available. Migration reads have one fixed public RPC fallback.
async function readJson(endpoint, init, fetcher, timeoutMs = 15000) {
  const response = await fetcher(endpoint, { ...init, credentials: 'omit', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`HTTP ${response.status}`); }
  const reader = response.body?.getReader(); if (!reader) throw new Error('Empty response');
  const parts = []; let size = 0;
  try {
    for (;;) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength;
      if (size > 2 * 1024 * 1024) throw new Error('Response limit'); parts.push(value); }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
const validRpc = payload => payload?.jsonrpc === '2.0' && payload.id === 1 && !Object.hasOwn(payload, 'error') && Object.hasOwn(payload, 'result');
const authority = value => { if (value === null) return 'revoked'; mintAddress(value); return 'active'; };

export async function normalizeActiveBoosts(address, payload, source) {
  mintAddress(address);
  if (!Array.isArray(payload) || payload.length > 1000) throw new Error('Invalid boost snapshot.');
  const counts = [], seen = new Map(); let invalidRecords = 0, matchingPools = 0;
  for (const row of payload) {
    if (row?.chainId !== 'solana' || typeof row.pairAddress !== 'string') { invalidRecords++; continue; }
    try { mintAddress(row.pairAddress); } catch { invalidRecords++; continue; }
    // Pair boosts belong to its base token. Quote-token membership cannot be
    // used to attribute another token's promotion to this mint.
    if (row.baseToken?.address !== address) continue;
    const active = row.boosts?.active;
    if (seen.has(row.pairAddress)) {
      const previous = seen.get(row.pairAddress);
      if (Number.isSafeInteger(active) && active >= 0 && Number.isSafeInteger(previous) && previous >= 0 && active !== previous) { counts.push(active); invalidRecords++; }
      continue;
    }
    seen.set(row.pairAddress, active); matchingPools++;
    if (active === undefined) continue;
    if (!Number.isSafeInteger(active) || active < 0) { invalidRecords++; continue; }
    counts.push(active);
  }
  const unique = [...new Set(counts)];
  return { address, status: invalidRecords ? 'partial' : 'available', matchingPools, observedCounts: unique,
    activeBoostUnits: unique.length === 1 ? unique[0] : null, disagreement: unique.length > 1,
    historicalCompleteness: 'not_established', source: { ...source, sha256: await sha256(payload) },
    scope: 'Current provider-reported boost units, not a count of purchases, payer identities or complete past history. Counts repeated across pools are not added. Missing boost fields remain unknown.' };
}

export async function normalizeMintAccount(address, payload, source) {
  if (!validRpc(payload)) throw new Error('Invalid RPC envelope');
  const slot = payload.result?.context?.slot;
  if (!Number.isSafeInteger(slot) || slot < 0 || !Object.hasOwn(payload.result, 'value')) throw new Error('Invalid RPC context');
  const receipt = { ...source, sha256: await sha256(payload) };
  const account = payload.result.value;
  if (account === null) return { status: 'not_found', address, slot, source: receipt, detail: 'This RPC returned no mint account at the confirmed slot.' };
  const parsed = account?.data?.parsed, info = parsed?.info;
  if (!TOKEN_PROGRAMS.has(account?.owner) || account.executable !== false || parsed?.type !== 'mint') return { status: 'not_mint', address, slot, source: receipt, detail: 'The returned account is not a supported SPL token mint.' };
  if (!info || !Number.isInteger(info.decimals) || info.decimals < 0 || info.decimals > 255 || info.isInitialized !== true
    || typeof info.supply !== 'string' || !/^\d{1,100}$/.test(info.supply) || !Object.hasOwn(info, 'mintAuthority') || !Object.hasOwn(info, 'freezeAuthority')) throw new Error('Invalid mint account');
  return { status: 'available', address, slot, owner: account.owner, decimals: info.decimals, supplyRaw: info.supply,
    mintAuthority: authority(info.mintAuthority), freezeAuthority: authority(info.freezeAuthority), source: receipt,
    detail: 'Confirmed mint-account state. This does not verify pool liquidity, migration history or token safety.' };
}

export function createPublicForensicReaders({ fetcher = (url, init) => globalThis.fetch(url, init), now = Date.now, WebSocketClass = globalThis.WebSocket } = {}) {
  const captureTime = () => new Date(now()).toISOString();
  const rpc = (method, params) => readJson(PUBLIC_RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, fetcher);
  const unavailable = source => ({ status: 'unavailable', source, detail: 'The live source could not be reached or validated. No result was substituted.' });
  return {
    async context(address) {
      mintAddress(address);
      const accountSource = { id: 'R1', name: 'Solana RPC mint account', endpoint: `${PUBLIC_RPC} · getAccountInfo (confirmed, jsonParsed)`, url: `https://explorer.solana.com/address/${address}`, capturedAt: captureTime() };
      const orderSource = { id: 'D1', name: 'DEX Screener promotion orders', endpoint: `https://api.dexscreener.com/orders/v1/solana/${address}`, url: `https://dexscreener.com/solana/${address}`, capturedAt: captureTime() };
      const [account, promotions] = await Promise.all([
        (async () => { try { const p = await rpc('getAccountInfo', [address, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
          return await normalizeMintAccount(address, p, { ...accountSource, capturedAt: captureTime() }); } catch { return unavailable(accountSource); } })(),
        (async () => { try { const payload = await readJson(orderSource.endpoint, { headers: { accept: 'application/json' } }, fetcher);
          return await normalizePromotions(address, { payload, capturedAt: captureTime(), source: orderSource }, 'D1'); } catch { return unavailable(orderSource); } })(),
      ]);
      return { address, account, promotions, capturedAt: captureTime(), providerReads: 2, mode: 'live' };
    },
    async migrations(address) {
      const response = await captureMigrations({ address, durationMs: 10000, WebSocketClass, now });
      return normalizeMigrationCapture(address, response, 'M1');
    },
    async boosts(address) {
      mintAddress(address);
      const source = { id: 'B1', name: 'DEX Screener current boost snapshot', endpoint: `https://api.dexscreener.com/token-pairs/v1/solana/${address}`, url: `https://dexscreener.com/solana/${address}`, capturedAt: captureTime() };
      try { const payload = await readJson(source.endpoint, { headers: { accept: 'application/json' } }, fetcher); return await normalizeActiveBoosts(address, payload, { ...source, capturedAt: captureTime() }); }
      catch { return { ...unavailable(source), historicalCompleteness: 'not_established' }; }
    },
    async raydiumPool(address, poolAddress) {
      mintAddress(address); mintAddress(poolAddress);
      const source = { id: 'R3', name: 'Solana RPC Raydium pool account', endpoint: `${PUBLIC_RPC} · getAccountInfo (confirmed, base64)`, url: `https://explorer.solana.com/address/${poolAddress}`, capturedAt: captureTime() };
      try { const payload = await rpc('getAccountInfo', [poolAddress, { encoding: 'base64', commitment: 'confirmed' }]);
        return await verifyRaydiumPool({ address, poolAddress, response: { payload, capturedAt: captureTime(), source } }); }
      catch { return { ...unavailable(source), migrationVerified: false }; }
    },
    async verifyMigration(address, record) {
      const attempts = []; let missing = null, source;
      for (const endpoint of [PUBLIC_RPC, MIGRATION_RPC_FALLBACK]) {
        source = { id: 'R2', name: 'Solana RPC migration transaction', provider: endpoint === PUBLIC_RPC ? 'PublicNode' : 'Solana public RPC', endpoint: endpoint + ' · getTransaction (confirmed, json, version <= 0)', url: record.transactionUrl, capturedAt: captureTime() };
        try {
          const payload = await readJson(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [record.signature, { encoding: 'json', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }] }) }, fetcher, 8000);
          if (!validRpc(payload)) throw new Error('Invalid transaction envelope');
          source.capturedAt = captureTime();
          attempts.push({ endpoint, status: payload.result === null ? 'not_found' : 'returned' });
          const result = await verifyTransaction({ reference: { kind: 'migration', mint: address, signature: record.signature, ...(record.destinationPool ? { poolAddress: record.destinationPool } : {}) }, response: { payload, capturedAt: captureTime(), source }, sourceId: 'R2' });
          // A returned failed or nonmatching transaction is conclusive for this read;
          // never query another provider to replace it with a favorable verdict.
          if (payload.result !== null) return { ...result, transportAttempts: attempts };
          missing = result;
        } catch { attempts.push({ endpoint, status: 'unavailable' }); }
      }
      return missing ? { ...missing, transportAttempts: attempts } : { ...unavailable(source), instructionVerified: false, signature: record.signature, transportAttempts: attempts };

    },
  };
}
