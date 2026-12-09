import { mintAddress } from './core.mjs';
import { researchPublic, inspectPublicPool } from './keyless-rest.mjs';

// The public workspace uses fixed keyless onchain REST reads. It has no access to
// local state, the private Pro key, an AI session, arbitrary tools, or a wallet.
export function createPublicResearchApi({ researcher = researchPublic, inspector = inspectPublicPool, now = Date.now, clientOrigin = null } = {}) {
  const reports = new Map(), pools = new Map(), pending = new Map();
  let windowStart = now(), reads = 0;
  const json = (value, status = 200, headers = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
  const take = cost => {
    if (now() - windowStart >= 60000) { windowStart = now(); reads = 0; }
    if (reads + cost > 12 || pending.size >= 3) return false;
    reads += cost; return true;
  };
  const trim = map => { while (map.size > 50) map.delete(map.keys().next().value); };
  const envelope = (report, hit) => ({ report, cache: { hit, maxAgeSeconds: 120 }, providerReads: hit ? 0 : 3, aiGenerated: false });
  return async function publicApi(request) {
    const url = new URL(request.url);
    if (!['/api/research', '/api/pool'].includes(url.pathname)) return null;
    if (request.method !== 'POST') return json({ error: 'Use POST for an explicit lookup.' }, 405, { Allow: 'POST' });
    // Browser-only calls are in-process, with their document origin supplied by
    // the UI. HTTP servers leave clientOrigin null and require the real header.
    if (url.search || (request.headers.get('origin') ?? clientOrigin) !== url.origin || ['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site'))) return json({ error: 'Open MintLens to make this lookup.' }, 403);
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return json({ error: 'Send an application/json request.' }, 415);
    let args;
    try {
      const reader = request.body?.getReader(); let text = '', size = 0;
      if (!reader) throw new Error();
      try { while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > 2048) throw new Error(); text += new TextDecoder().decode(value); } }
      finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
      args = JSON.parse(text);
      const keys = url.pathname === '/api/research' ? ['address'] : ['address', 'poolAddress', 'reportId'];
      if (!args || Array.isArray(args) || Object.keys(args).length !== keys.length || keys.some(k => typeof args[k] !== 'string')) throw new Error();
      mintAddress(args.address); if (args.poolAddress) mintAddress(args.poolAddress);
    } catch { return json({ error: 'Enter a complete Solana mint address. Only the requested lookup fields are accepted.' }, 400); }
    const isResearch = url.pathname === '/api/research';
    const key = isResearch ? `mint:${args.address}` : `pool:${args.address}:${args.poolAddress}`;
    // A pool check must come from a real, recently returned sample.
    if (!isResearch) {
      const entry = reports.get(args.address);
      if (!entry || entry.report.id !== args.reportId || now() - entry.at > 600000 || !entry.report.facts.pools.some(p => p.address === args.poolAddress)) return json({ error: 'Look up this mint again, then choose a pool from its returned sample.' }, 409);
    }
    const cached = isResearch ? reports.get(args.address) : pools.get(key);
    if (cached && now() - cached.at < 120000) return json(isResearch ? envelope(cached.report, true) : { observation: cached.observation, cached: true, providerReads: 0 });
    if (pending.has(key)) {
      try { const result = await pending.get(key); return json(isResearch ? envelope(result.report, true) : { ...result, cached: true, providerReads: 0 }); }
      catch { return json({ error: 'CoinGecko could not return usable evidence for this lookup. Try again after a short pause.' }, 503); }
    }
    if (!take(isResearch ? 3 : 1)) return json({ error: 'The shared lookup limit is busy. Try again in a minute; saved investigations remain available.' }, 429, { 'Retry-After': '60' });
    const job = (async () => {
      if (isResearch) {
        const original = await researcher(args.address);
        if (original.mode !== 'live' || original.facts.address !== args.address || original.coverage.available === 0) throw new Error('unavailable');
        // Source fingerprints and normalized facts are public; raw provider payloads are not.
        const report = { ...original, sources: original.sources.map(({ payload, ...source }) => source) };
        reports.set(args.address, { report, at: now() }); trim(reports);
        return envelope(report, false);
      }
      const { payload, ...observation } = await inspector(args.address, args.poolAddress);
      if (observation.address !== args.address || observation.poolAddress !== args.poolAddress) throw new Error('identity');
      pools.set(key, { observation, at: now() }); trim(pools);
      return { observation, cached: false, providerReads: 1 };
    })();
    pending.set(key, job);
    try { return json(await job); }
    catch (error) {
      return json({ error: 'CoinGecko could not return usable evidence for this lookup. Check the mint or try again after a short pause.', code: error.message === 'unavailable' ? 'sources_unavailable' : error.name === 'TypeError' ? 'transport_unavailable' : 'source_validation' }, 503);
    }
    finally { pending.delete(key); }
  };
}
