import { mintAddress, numeric, sha256 } from '../worker/core.mjs';

export const EVENT_VENUES = new Set(['pumpswap', 'meteora-damm-v2']);
const isoDateTime = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value);

export function transactionSignature(value) {
  if (typeof value !== 'string' || value.length < 64 || value.length > 90) return false;
  let integer = 0n;
  for (const character of value) {
    const digit = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(character);
    if (digit < 0) return false;
    integer = integer * 58n + BigInt(digit);
  }
  let bytes = value.match(/^1*/)[0].length;
  while (integer) { bytes++; integer >>= 8n; }
  return bytes === 64;
}

// Preserve token quantities exactly instead of coercing them to floating point.
export function decimalQuantity(value) {
  if (typeof value !== 'string' || value.length > 160) return null;
  const match = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(value);
  if (!match) return null;
  const exponent = Number(match[3] ?? 0);
  if (!Number.isInteger(exponent) || Math.abs(exponent) > 300) return null;
  let digits = (match[1] + (match[2] ?? '')).replace(/^0+/, '') || '0';
  if (digits === '0') return '0';
  const scale = (match[2]?.length ?? 0) - exponent;
  if (scale <= 0) return digits + '0'.repeat(-scale);
  digits = digits.padStart(scale + 1, '0');
  return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/0+$/, '').replace(/\.$/, '');
}

export function liquidityWindow(since, until) {
  const start = isoDateTime(since) ? Date.parse(since) : NaN;
  const end = isoDateTime(until) ? Date.parse(until) : NaN;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 7 * 86400000) throw new Error('Event window must be ordered and no longer than seven days.');
  return { since: new Date(start).toISOString(), until: new Date(end).toISOString() };
}

export async function normalizeLiquidityEvents({ observation, pages, window, paginationComplete, failure = null }) {
  if (!Array.isArray(pages) || pages.length < 1 || pages.length > 2) throw new Error('One or two retrieved event pages are required.');
  const { address, poolAddress, facts } = observation;
  mintAddress(address); mintAddress(poolAddress); window = liquidityWindow(window.since, window.until);
  if (!EVENT_VENUES.has(facts.dex)) throw new Error('Liquidity events are unsupported for this venue.');
  const base = facts.baseTokenId?.replace(/^solana_/, '');
  const quote = facts.quoteTokenId?.replace(/^solana_/, '');
  mintAddress(base); mintAddress(quote);
  const byId = new Map(); const conflicted = new Set(); const conflicts = []; const sources = [];
  let invalidRecords = 0; let duplicates = 0; let outsideWindow = 0;
  for (const page of pages) {
    if (!Array.isArray(page.payload?.data)) throw new Error('Liquidity-event page is malformed.');
    sources.push({ id: page.sourceId, name: 'Liquidity events by pool address', capturedAt: page.capturedAt,
      endpoint: `/onchain/networks/solana/pools/${poolAddress}/liquidity_events`, url: `https://www.geckoterminal.com/solana/pools/${poolAddress}`,
      sha256: await sha256(page.payload) });
    for (const [index, item] of page.payload.data.entries()) {
      const a = item?.attributes; const at = isoDateTime(a?.block_timestamp) ? Date.parse(a.block_timestamp) : NaN;
      const baseAmount = decimalQuantity(a?.base_token_amount); const quoteAmount = decimalQuantity(a?.quote_token_amount);
      if (item?.type !== 'liquidity_event' || typeof item.id !== 'string' || !item.id.startsWith('solana_') || item.id.length > 320 || !['add', 'remove'].includes(a?.kind) || !transactionSignature(a?.tx_hash) || !Number.isSafeInteger(a?.block_number) || a.block_number < 0 || !Number.isFinite(at) || a.base_token_address !== base || a.quote_token_address !== quote || baseAmount === null || quoteAmount === null || (baseAmount === '0' && quoteAmount === '0')) { invalidRecords++; continue; }
      try { mintAddress(a.tx_from_address); } catch { invalidRecords++; continue; }
      const reportedUsd = numeric(a.volume_in_usd);
      const event = { id: item.id, network: 'solana', poolAddress, mint: address, kind: a.kind,
        timestamp: new Date(at).toISOString(), slot: a.block_number, txHash: a.tx_hash, sender: a.tx_from_address,
        baseToken: base, quoteToken: quote, baseAmount, quoteAmount,
        combinedUsd: reportedUsd !== null && reportedUsd >= 0 ? reportedUsd : null,
        transactionUrl: `https://explorer.solana.com/tx/${a.tx_hash}` };
      // Preserve the existing event fingerprint format when adding slot metadata.
      const { mint: contextMint, slot: contextSlot, ...canonicalEvent } = event;
      const fingerprint = await sha256(canonicalEvent);
      const refs = [{ sourceId: page.sourceId, pointer: `/data/${index}/attributes` }];
      const previous = byId.get(event.id);
      if (previous && (previous.fingerprint !== fingerprint || previous.slot !== event.slot)) {
        conflicted.add(event.id); conflicts.push({ id: event.id, fingerprint }); continue;
      }
      if (previous) { duplicates++; previous.refs.push(...refs); continue; }
      byId.set(event.id, { ...event, fingerprint, refs });
    }
  }
  const events = [...byId.values()].filter(event => {
    if (conflicted.has(event.id)) return false;
    const at = Date.parse(event.timestamp);
    if (at < Date.parse(window.since) || at > Date.parse(window.until)) { outsideWindow++; return false; }
    return true;
  });
  const removals = events.filter(event => event.kind === 'remove');
  const usd = removals.every(event => event.combinedUsd !== null) ? removals.reduce((sum, event) => sum + event.combinedUsd, 0) : null;
  return { address, poolAddress, dex: facts.dex, status: failure || !paginationComplete || invalidRecords || conflicted.size ? 'partial' : 'available', window,
    events, sources, conflicts, summary: { additions: events.filter(event => event.kind === 'add').length, removals: removals.length,
      combinedRemovalUsd: Number.isFinite(usd) ? usd : null },
    coverage: { pages: pages.length, complete: !!paginationComplete && !failure && invalidRecords === 0 && conflicted.size === 0,
      paginationComplete: !!paginationComplete, invalidRecords, conflicts: conflicted.size, duplicates, outsideWindow, failure,
      providerHistory: 'Documented from May 2026; completeness describes returned provider pages, not every onchain event.' } };
}
