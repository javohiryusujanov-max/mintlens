import { research, mintAddress, poolObservation } from './core.mjs';

// Fixed public onchain reads. The local AI tools retain their MCP/Pro transports.
// Browser requests never select a host, arbitrary path, code, key or SDK operation.
export class KeylessOnchainClient {
  constructor(fetcher = (url, init) => globalThis.fetch(url, init)) { this.fetcher = fetcher; }
  async get(path) {
    if (!/^\/networks\/solana\/(?:tokens\/[1-9A-HJ-NP-Za-km-z]{32,44}(?:\/info|\/pools)?|pools\/[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(path)) throw new Error('Unsupported public data route.');
    const url = new URL(`https://api.geckoterminal.com/api/v2${path}`);
    if (path.endsWith('/pools')) url.search = 'include=base_token,quote_token,dex&page=1';
    else if (path.includes('/pools/')) url.search = 'include=base_token,quote_token,dex';
    const response = await this.fetcher(url.href, { redirect: 'error', signal: AbortSignal.timeout(20000), headers: { accept: 'application/json' } });
    if (!response.ok) { await response.body?.cancel(); throw new Error(`Public onchain source returned HTTP ${response.status}.`); }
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
      try { raw[key] = { status: 'ok', payload: await this.get(path), observedAt: new Date().toISOString() }; }
      catch { raw[key] = { status: 'unavailable', observedAt: new Date().toISOString() }; }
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
