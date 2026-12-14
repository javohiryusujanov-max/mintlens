import { research, mintAddress, poolObservation } from './core.mjs';

// Fixed public onchain reads. The local AI tools retain their MCP/Pro transports.
// Browser requests never select a host, arbitrary path, code, key or SDK operation.
export class KeylessOnchainClient {
  constructor(fetcher = (url, init) => globalThis.fetch(url, init), { sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), retryAttempts = 2 } = {}) { this.fetcher = fetcher; this.sleep = sleep; this.retryAttempts = Math.max(1, Math.min(3, retryAttempts)); }
  requestSpec(path) { return { url: new URL(`https://api.geckoterminal.com/api/v2${path}`), headers: { accept: 'application/json' } }; }
  async get(path, chartMint) {
    if (!/^\/networks\/solana\/(?:tokens\/[1-9A-HJ-NP-Za-km-z]{32,44}(?:\/info|\/pools)?|pools\/[1-9A-HJ-NP-Za-km-z]{32,44}(?:\/ohlcv\/hour)?)$/.test(path)) throw new Error('Unsupported public data route.');
    const { url, headers } = this.requestSpec(path);
    if (path.endsWith('/ohlcv/hour')) { mintAddress(chartMint); url.search = new URLSearchParams({ aggregate: '1', limit: '168', currency: 'usd', token: chartMint, include_empty_intervals: 'false' }); }
    if (path.endsWith('/pools')) url.search = 'include=base_token,quote_token,dex&page=1';
    else if (path.includes('/pools/') && !path.endsWith('/ohlcv/hour')) url.search = 'include=base_token,quote_token,dex';
    let response;
    for (let attempt = 0; attempt < this.retryAttempts; attempt++) {
      try { response = await this.fetcher(url.href, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers }); }
      catch (error) { if (attempt === this.retryAttempts - 1) throw error; await this.sleep(600 * 2 ** attempt); continue; }
      if (![429, 502, 503, 504].includes(response.status) || attempt === this.retryAttempts - 1) break;
      const retry = response.headers.get('retry-after');
      const delay = retry === null ? 600 * 2 ** attempt : /^\d+$/.test(retry) ? Number(retry) * 1000 : Math.max(0, Date.parse(retry) - Date.now());
      // Never retry earlier than Retry-After; long cooldowns return to the cache.
      if (!Number.isFinite(delay) || delay > 1500) break;
      await response.body?.cancel(); await this.sleep(Math.max(600, delay));
    }
    if (!response.ok) { await response.body?.cancel(); const error = new Error(`Onchain source returned HTTP ${response.status}.`); error.status = response.status; throw error; }
    const reader = response.body?.getReader(); if (!reader) throw new Error('Empty onchain response.');
    const chunks = []; let size = 0;
    try { while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > 2000000) throw new Error('Onchain response exceeded size limit.'); chunks.push(value); } }
    finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  async collect(address) {
    mintAddress(address); const raw = {};
    await Promise.all([['info', `/networks/solana/tokens/${address}/info`], ['market', `/networks/solana/tokens/${address}`], ['pools', `/networks/solana/tokens/${address}/pools`]].map(async ([key, path]) => {
      try { raw[key] = { status: 'ok', httpStatus: 200, payload: await this.get(path), observedAt: new Date().toISOString() }; }
      catch (error) {
        if (!error.status) console.error('MintLens fixed-provider transport:', error.name, String(error.message).replace(/CG-[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 180));
        raw[key] = { status: 'unavailable', httpStatus: error.status ?? null, observedAt: new Date().toISOString() };
      }
    }));
    return raw;
  }
  async inspect(address, pool) {
    mintAddress(address); mintAddress(pool);
    const result = poolObservation(address, pool, await this.get(`/networks/solana/pools/${pool}`));
    result.source.endpoint = `/api/v2/networks/solana/pools/${pool}`; result.source.transport = 'GeckoTerminal public REST'; return result;
  }
}
export async function researchPublic(address) {
  const report = await research(address, { mode: 'live', sourceBackend: 'keyless_geckoterminal_rest', collector: mint => new KeylessOnchainClient().collect(mint) });
  for (const source of report.sources) { source.endpoint = source.endpoint.replace('/onchain/', '/api/v2/'); source.transport = 'GeckoTerminal public REST'; }
  return report;
}
export const inspectPublicPool = (address, pool) => new KeylessOnchainClient().inspect(address, pool);
