import { mintAddress, sha256 } from './core.mjs';
const text = (value, max = 240) => typeof value === 'string' ? value.slice(0, max) : '';
const pct = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const addressOrNull = value => { try { return mintAddress(value); } catch { return null; } };
export async function normalizeRugCheck(address, payload, source) {
  mintAddress(address);
  if (!payload || payload.mint !== address) throw Object.assign(new Error('RugCheck identity mismatch.'), { code: 'identity_mismatch' });
  // token/markets/topHolders are optional, including null in real reports.
  // A matching mint remains mandatory; missing coverage never becomes a zero.
  if (![payload.token && typeof payload.token === 'object' && !Array.isArray(payload.token), Array.isArray(payload.risks), Array.isArray(payload.topHolders), Array.isArray(payload.markets)].some(Boolean)) throw Object.assign(new Error('No recognized report fields.'), { code: 'invalid_report' });
  const warnings = [], holders = [], seen = new Set(); let holderRowsValid = Array.isArray(payload.topHolders) && payload.topHolders.length <= 500;
  for (const row of holderRowsValid ? payload.topHolders : []) {
    const account = addressOrNull(row?.address), share = pct(row?.pct);
    if (!account || share === null || seen.has(account)) { holderRowsValid = false; continue; }
    seen.add(account); holders.push({ address: account, owner: addressOrNull(row.owner), pct: share, insider: typeof row.insider === 'boolean' ? row.insider : null });
  }
  const total = holders.sort((a,b) => b.pct - a.pct).slice(0,10).reduce((sum, row) => sum + row.pct, 0);
  const top10AccountSharePct = holderRowsValid && holders.length > 0 && total <= 100 ? total : null;
  if (Array.isArray(payload.topHolders) && top10AccountSharePct === null) warnings.push('Holder concentration could not be validated.');
  const markets = [], pools = new Set();
  for (const market of Array.isArray(payload.markets) ? payload.markets.slice(0,200) : []) {
    const pool = addressOrNull(market?.pubkey), lp = market?.lp;
    if (!pool || pools.has(pool) || ![market.mintA, market.mintB].includes(address) || lp && (lp.baseMint && lp.baseMint !== market.mintA || lp.quoteMint && lp.quoteMint !== market.mintB)) { warnings.push('An unrelated, duplicate or malformed market was excluded.'); continue; }
    pools.add(pool); markets.push({ poolAddress: pool, venue: text(market.marketType,60), lpMint: addressOrNull(market.mintLP ?? lp?.lpMint), lockedPct: pct(lp?.lpLockedPct), burnedPct: null,
      scope: 'RugCheck-reported LP locked percentage for this pool. A separate burn percentage is not established by this response.' });
  }
  const risks = (Array.isArray(payload.risks) ? payload.risks : []).slice(0,40).map(risk => ({ name: text(risk?.name,120), description: text(risk?.description), value: text(risk?.value,120), level: ['info','warn','danger'].includes(risk?.level) ? risk.level : 'unreported' })).filter(risk => risk.name);
  const detectedAt = typeof payload.detectedAt === 'string' && Number.isFinite(Date.parse(payload.detectedAt)) ? new Date(payload.detectedAt).toISOString() : null;
  return { address, status: 'available', creator: addressOrNull(payload.creator),
    creatorBalanceRaw: count(payload.creatorBalance) !== null ? String(payload.creatorBalance) : typeof payload.creatorBalance === 'string' && /^\d{1,100}$/.test(payload.creatorBalance) ? payload.creatorBalance : null,
    top10AccountSharePct, holderAccounts: holders.slice(0,20), reportedHolderCount: count(payload.totalHolders),
    insiderFlaggedAccounts: holders.filter(row => row.insider === true).length, insiderFlagsReturned: holders.filter(row => row.insider !== null).length,
    graphInsidersDetected: count(payload.graphInsidersDetected), insiderNetworksReturned: Array.isArray(payload.insiderNetworks) ? payload.insiderNetworks.length : null,
    riskCoverage: Array.isArray(payload.risks) ? 'returned' : 'unavailable', creatorInsiderFlags: risks.filter(risk => /creator|insider|bundl/i.test(risk.name)), risks, markets, lockerScanStatus: text(payload.lockerScanStatus,60) || null,
    tokenDetectedAt: detectedAt, reportUpdatedAt: null, warnings,
    source: { ...source, httpStatus: 200, sha256: await sha256(payload) },
    scope: 'Provider-reported screening, not an independent audit or safety verdict. Token-account concentration can include pool vaults and custodians. Creator balance uses provider raw units. Detection time is not report freshness; report update time is not supplied.' };
}
export function createRugCheckReader({ fetcher = (url, init) => globalThis.fetch(url, init), now = Date.now } = {}) {
  return async address => {
    mintAddress(address);
    const source = { id: 'G1', name: 'RugCheck token report', provider: 'RugCheck', endpoint: `https://api.rugcheck.xyz/v1/tokens/${address}/report`, url: `https://rugcheck.xyz/tokens/${address}`, capturedAt: new Date(now()).toISOString(), httpStatus: null };
    try {
      const response = await fetcher(source.endpoint, { redirect: 'manual', credentials: 'omit', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      source.httpStatus = response.status; source.capturedAt = new Date(now()).toISOString();
      if (!response.ok) { const retry = response.headers.get('retry-after'); const retryAfterSeconds = retry && /^\d+$/.test(retry) ? Number(retry) : retry && Number.isFinite(Date.parse(retry)) ? Math.max(0, Math.ceil((Date.parse(retry) - now()) / 1000)) : null; await response.body?.cancel(); return { address, status: 'unavailable', retryAfterSeconds, source, detail: `RugCheck returned HTTP ${response.status}. No safety or LP result inferred.` }; }
      const reader = response.body?.getReader(); if (!reader) throw new Error('Empty report');
      const chunks = []; let size = 0;
      try { for (;;) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > 2000000) throw new Error('Report too large'); chunks.push(value); } } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
      const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
      return await normalizeRugCheck(address, JSON.parse(new TextDecoder().decode(bytes)), source);
    } catch (error) {
      const failure = error.code === 'identity_mismatch' ? 'identity_mismatch' : error.code === 'invalid_report' ? 'invalid_report' : error.name === 'SyntaxError' ? 'invalid_json' : error.name === 'TimeoutError' || error.name === 'AbortError' ? 'timeout' : source.httpStatus === 200 ? 'invalid_report' : 'transport';
      const reason = { identity_mismatch: 'The report mint does not match this token; the report was rejected.', invalid_report: 'The returned report could not be validated.', invalid_json: 'The upstream response was not valid JSON.', timeout: 'RugCheck did not respond before the timeout.', transport: 'The server could not reach RugCheck.' }[failure];
      return { address, status: 'unavailable', failure, source, detail: reason + ' Missing values remain unknown.' };
    }
  };
}
