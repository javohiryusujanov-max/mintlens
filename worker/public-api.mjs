import { mintAddress } from './core.mjs';
import { researchPublic, inspectPublicPool } from './keyless-rest.mjs';
import { createPublicForensicReaders } from './public-forensics.mjs';

// The public workspace uses fixed keyless onchain REST reads. It has no access to
// local state, the private Pro key, an AI session, arbitrary tools, or a wallet.
export function createPublicResearchApi({ researcher = researchPublic, inspector = inspectPublicPool, forensicReaders = createPublicForensicReaders(), now = Date.now, clientOrigin = null } = {}) {
  const reports = new Map(), pools = new Map(), pending = new Map(), contexts = new Map(), migrations = new Map(), verifications = new Map();
  let windowStart = now(), reads = 0, extraReads = 0, streamActive = false;
  const json = (value, status = 200, headers = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
  const take = (cost, extra = false) => {
    if (now() - windowStart >= 60000) { windowStart = now(); reads = 0; extraReads = 0; }
    if ((extra ? extraReads + cost > 8 : reads + cost > 12) || pending.size >= 3) return false;
    if (extra) extraReads += cost; else reads += cost; return true;
  };
  const trim = map => { while (map.size > 50) map.delete(map.keys().next().value); };
  const envelope = (report, hit) => ({ report, cache: { hit, maxAgeSeconds: 120 }, providerReads: hit ? 0 : 3, aiGenerated: false });
  return async function publicApi(request) {
    const url = new URL(request.url);
    const supplementary = ['/api/context', '/api/migrations', '/api/migration-transaction'].includes(url.pathname);
    if (!['/api/research', '/api/pool'].includes(url.pathname) && !supplementary) return null;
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
      const keys = url.pathname === '/api/research' ? ['address'] : url.pathname === '/api/pool' ? ['address', 'poolAddress', 'reportId']
        : url.pathname === '/api/migration-transaction' ? ['address', 'reportId', 'signature'] : ['address', 'reportId'];
      if (!args || Array.isArray(args) || Object.keys(args).length !== keys.length || keys.some(k => typeof args[k] !== 'string')) throw new Error();
      mintAddress(args.address); if (args.poolAddress) mintAddress(args.poolAddress);
    } catch { return json({ error: 'Enter a complete Solana mint address. Only the requested lookup fields are accepted.' }, 400); }
    if (supplementary) {
      const entry = reports.get(args.address);
      if (!entry || entry.report.id !== args.reportId || now() - entry.at > 600000) return json({ error: 'Inspect this mint again before checking its supplementary evidence.' }, 409);
      const isContext = url.pathname === '/api/context', isWindow = url.pathname === '/api/migrations';
      const map = isContext ? contexts : isWindow ? migrations : verifications;
      const key = `${url.pathname}:${args.reportId}${args.signature ? ':' + args.signature : ''}`;
      const cached = map.get(key);
      if (cached && now() - cached.at < (isWindow ? 600000 : 120000)) return json({ result: cached.result, cached: true, providerReads: 0 });
      let record;
      if (!isContext && !isWindow) {
        record = migrations.get(`/api/migrations:${args.reportId}`)?.result.records?.find(row => row.signature === args.signature);
        if (!record) return json({ error: 'Select a migration report received for this mint in the current observation window.' }, 409);
      }
      if (pending.has(key)) {
        try { return json({ result: await pending.get(key), cached: true, providerReads: 0 }); }
        catch { return json({ error: 'The supplementary evidence check could not finish. No sample data was substituted.' }, 503); }
      }
      if (isWindow && streamActive) return json({ error: 'A migration observation is already in progress. Wait for it to finish.' }, 409);
      const cost = isContext ? 2 : 1;
      if (!take(cost, true)) return json({ error: 'The supplementary-source limit is busy. Try again in a minute. The CoinGecko snapshot remains available.' }, 429, { 'Retry-After': '60' });
      if (isWindow) streamActive = true;
      const job = (async () => {
        const result = await (isContext ? forensicReaders.context(args.address) : isWindow ? forensicReaders.migrations(args.address) : forensicReaders.verifyMigration(args.address, record));
        map.set(key, { at: now(), result }); trim(map); return result;
      })();
      pending.set(key, job);
      try { return json({ result: await job, cached: false, providerReads: cost }); }
      catch { return json({ error: 'The supplementary evidence check could not finish. No sample data was substituted.' }, 503); }
      finally { pending.delete(key); if (isWindow) streamActive = false; }
    }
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
