import { mintAddress } from './core.mjs';
import { researchPublic, inspectPublicPool } from './keyless-rest.mjs';
import { createPublicForensicReaders } from './public-forensics.mjs';
import { transactionSignature } from '../src/liquidity-events.mjs';

// The public workspace uses fixed keyless onchain REST reads. It has no access to
// local state, the private Pro key, an AI session, arbitrary tools, or a wallet.
export function createPublicResearchApi({ presetReader = null, freshTtlMs = 120000, researcher = researchPublic, inspector = inspectPublicPool, forensicReaders = createPublicForensicReaders(), now = Date.now, clientOrigin = null, marketPanels = null, extraReadLimit = 8, rugcheckReader = null, historicalMigrationReader = null, livePriceStream = null, sharedRugCache = globalThis.caches?.default, sharedReportCache = globalThis.caches?.default, sharedMigrationCache = globalThis.caches?.default } = {}) {
  const panelCache = new Map();
  const reports = new Map(), reportVersions = new Map(), pools = new Map(), pending = new Map(), contexts = new Map(), migrations = new Map(), verifications = new Map(), referenceChecks = new Map();
  const reportKey = (origin, id) => new Request(`${origin}/__mintlens_internal_cache/report-v1/${encodeURIComponent(id)}`);
  const boundReport = async (args, origin) => {
    const valid = entry => entry?.report?.id === args.reportId && entry.report.facts?.address === args.address && Array.isArray(entry.report.facts.pools) && Number.isFinite(entry.at) && now() >= entry.at && now() - entry.at <= 600000;
    const local = reportVersions.get(args.reportId);
    if (valid(local)) return local;
    if (sharedReportCache) { try { const response = await sharedReportCache.match(reportKey(origin, args.reportId)); const entry = response && await response.json(); if (valid(entry)) { reportVersions.set(args.reportId, entry); trim(reportVersions); return entry; } } catch {} }
    return null;
  };
  let windowStart = now(), reads = 0, extraReads = 0, streamActive = false;
  const json = (value, status = 200, headers = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
  const take = (cost, extra = false) => {
    if (now() - windowStart >= 60000) { windowStart = now(); reads = 0; extraReads = 0; }
    if ((extra ? extraReads + cost > extraReadLimit : reads + cost > 12) || pending.size >= 6) return false;
    if (extra) extraReads += cost; else reads += cost; return true;
  };
  const trim = map => { while (map.size > 50) map.delete(map.keys().next().value); };
  const envelope = (report, hit, reason = null) => ({ report, cache: { hit, maxAgeSeconds: freshTtlMs / 1000, stale: !!reason, reason, capturedAt: report.completedAt }, providerReads: hit ? 0 : 3, aiGenerated: false, capabilities: { livePrice: !!livePriceStream } });
  const fallback = async (address, reason, origin) => {
    const entry = reports.get(address);
    if (entry && now() - entry.at <= 3600000) return envelope(entry.report, true, reason);
    const report = presetReader && await presetReader(address);
    if (!report || report.facts.address !== address) return null;
    const binding = { report, at: now() }; reportVersions.set(report.id, binding); trim(reportVersions);
    if (sharedReportCache) { try { await sharedReportCache.put(reportKey(origin, report.id), Response.json(binding, { headers: { 'Cache-Control':'public, max-age=600' } })); } catch {} }
    const value = envelope(report, true, reason); value.cache.archivedExample = true; return value;
  };
  return async function publicApi(request) {
    const url = new URL(request.url);
    const supplementary = ['/api/context', '/api/migrations', '/api/migration-transaction', '/api/migration-reference', '/api/migration-reference-live', '/api/boosts', '/api/raydium-pool', '/api/raydium-pool-reference', '/api/history', '/api/quotes', '/api/rugcheck', '/api/live-price'].includes(url.pathname);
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
      const keys = url.pathname === '/api/quotes' ? ['address', 'reportId', 'size'] : url.pathname === '/api/research' ? ['address'] : ['/api/pool', '/api/raydium-pool', '/api/raydium-pool-reference', '/api/history'].includes(url.pathname) ? ['address', 'poolAddress', 'reportId']
        : ['/api/migration-transaction', '/api/migration-reference', '/api/migration-reference-live'].includes(url.pathname) ? ['address', 'reportId', 'signature'] : ['address', 'reportId'];
      if (!args || Array.isArray(args) || Object.keys(args).length !== keys.length || keys.some(k => typeof args[k] !== 'string')) throw new Error();
      mintAddress(args.address); if (args.poolAddress) mintAddress(args.poolAddress);
    } catch { return json({ error: 'Enter a complete Solana mint address. Only the requested lookup fields are accepted.' }, 400); }
    if (args.signature !== undefined && !transactionSignature(args.signature)) return json({ error: 'Enter a valid Solana transaction signature encoded as 64-byte base58.' }, 400);
    if (supplementary) {
      const entry = await boundReport(args, url.origin);
      if (!entry) return json({ error: 'This evidence binding expired.', code: 'report_expired' }, 409);
      if (url.pathname === '/api/live-price') {
        if (!livePriceStream) return json({ error: 'Live price watching is not enabled on this deployment.' }, 503);
        if (!take(1, true)) return json({ error: 'Live watch read budget is busy. Try again in a minute.' }, 429, { 'Retry-After': '60' });
        return livePriceStream.open(args.address, { signal: request.signal });
      }
      if (url.pathname === '/api/rugcheck') {
        if (!rugcheckReader) return json({ error: 'RugCheck is available through the hosted server route.' }, 503);
        const key = `rugcheck:${args.address}`, sharedKey = new Request(`${url.origin}/__mintlens_internal_cache/rugcheck-v2/${args.address}`);
        let cached = panelCache.get(key);
        if (!cached && sharedRugCache) { try { const hit = await sharedRugCache.match(sharedKey); const stored = hit && await hit.json(); if (stored?.result?.address === args.address && Number.isFinite(stored.at) && now() >= stored.at && now() - stored.at < 3600000) { cached = stored; panelCache.set(key, stored); trim(panelCache); } } catch {} }
        if (cached?.result.status === 'available' && now() - cached.at >= 3600000) cached = cached.lastFailure ? { ...cached, result: cached.lastFailure, at: cached.failedAt } : null;
        const cachedEnvelope = () => ({ result: cached.result, cached: true, ...(cached.result.status === 'available' && cached.retryAt > now() ? { stale: true, reason: cached.retryReason ?? 'upstream_unavailable', upstreamAttempt: cached.lastAttempt } : {}), retryAt: cached.retryAt > now() ? new Date(cached.retryAt).toISOString() : null });
        if (cached?.retryAt > now() || cached?.result.status === 'available' && now() - cached.at < 300000) return json(cachedEnvelope());
        if (pending.has(key)) { try { return json(await pending.get(key)); } catch { return json({ error: 'RugCheck check unavailable.' }, 503); } }
        if (!take(1, true)) return cached?.result.status === 'available' && now() - cached.at < 3600000 ? json({ result: cached.result, cached: true, stale: true, reason: 'rate_limit' }) : json({ error: 'RugCheck read budget is busy. Try again in a minute.' }, 429, { 'Retry-After': '60' });
        const job = (async () => {
          const result = await rugcheckReader(args.address);
          if (result.address !== args.address) throw new Error('RugCheck identity mismatch');
          const failures = result.status === 'available' ? 0 : (cached?.failures ?? 0) + 1;
          const retryAt = failures ? now() + Math.max(Math.min(300000, 30000 * 2 ** Math.min(failures - 1, 4)), (result.retryAfterSeconds ?? 0) * 1000) : 0;
          const stale = result.status !== 'available' && cached?.result.status === 'available' && now() - cached.at < 3600000;
          const lastAttempt = { httpStatus: result.source?.httpStatus ?? null, capturedAt: result.source?.capturedAt ?? new Date(now()).toISOString(), failure: result.failure ?? null };
          const saved = { result: stale ? cached.result : result, at: stale ? cached.at : now(), failures, retryAt, lastAttempt, lastFailure: failures ? result : null, failedAt: failures ? now() : null, retryReason: result.source?.httpStatus === 429 ? 'rate_limit' : 'upstream_unavailable' };
          panelCache.set(key, saved); trim(panelCache);
          if (sharedRugCache) { try { await sharedRugCache.put(sharedKey, Response.json(saved, { headers: { 'Cache-Control': 'public, max-age=3600' } })); } catch {} }
          return { result: saved.result, cached: !!stale, ...(stale ? { stale: true, reason: saved.retryReason, upstreamAttempt: lastAttempt } : {}), retryAt: retryAt ? new Date(retryAt).toISOString() : null };
        })(); pending.set(key, job);
        try { return json(await job); } catch { return json({ error: 'RugCheck report could not be validated.' }, 503); } finally { pending.delete(key); }
      }
      if (['/api/history', '/api/quotes'].includes(url.pathname)) {
        const history = url.pathname === '/api/history';
        if (!marketPanels) return json({ error: 'Market panels are available on the hosted server and Site preview.' }, 503);
        if (history && !entry.report.facts.pools.some(pool => pool.address === args.poolAddress)) return json({ error: 'Choose a pool from the returned sample.' }, 409);
        if (!history && !['100','500','2500','10000'].includes(args.size)) return json({ error: 'Select one supported quote size.' }, 400);
        const key = `${url.pathname}:${args.reportId}:${args.poolAddress ?? args.size}`, cached = panelCache.get(key);
        if (cached && now() - cached.at < (history ? 120000 : 15000)) return json({ result: cached.result, cached: true });
        if (pending.has(key)) { try { return json({ result: await pending.get(key), cached: true }); } catch { return json({ error: 'This panel is unavailable; no sample values substituted.' }, 503); } }
        if (!take(history ? 1 : 2, !history)) { const preset = history && presetReader && await presetReader(args.address, args.poolAddress); if (preset) return json({ result: preset, cached: true, stale: true, archivedExample: true, reason: 'rate_limit' }); return json({ error: 'Panel read budget is busy. Try again in a minute.' }, 429, { 'Retry-After': '60' }); }
        const job = history ? marketPanels.history(args.address, args.poolAddress) : marketPanels.quotes(entry.report, Number(args.size));
        pending.set(key, job);
        try { const result = await job; panelCache.set(key, { at: now(), result }); trim(panelCache); return json({ result, cached: false }); }
        catch (error) {
          const preset = history && presetReader && await presetReader(args.address, args.poolAddress);
          if (preset) return json({ result: preset, cached: true, stale: true, archivedExample: true, reason: error.status === 429 ? 'rate_limit' : 'upstream_unavailable' });
          if (history && cached && now() - cached.at < 3600000) return json({ result: cached.result, cached: true, stale: true, reason: error.status === 429 ? 'rate_limit' : 'upstream_unavailable' });
          return json({ error: history ? 'Price history is unavailable for this checked pool. No candles were fabricated.' : 'Quote ladder unavailable. No execution prices were fabricated.' }, 503);
        } finally { pending.delete(key); }
      }
      const isContext = url.pathname === '/api/context', isWindow = url.pathname === '/api/migrations', isReference = ['/api/migration-reference', '/api/migration-reference-live'].includes(url.pathname), forceLive = url.pathname === '/api/migration-reference-live', isBoosts = url.pathname === '/api/boosts', isRaydium = ['/api/raydium-pool', '/api/raydium-pool-reference'].includes(url.pathname);
      if (isReference && historicalMigrationReader) {
        const referenceKey = `${args.address}:${args.signature}`, sharedKey = new Request(`${url.origin}/__mintlens_internal_cache/migration-check-v1/${referenceKey}`);
        let previous = referenceChecks.get(referenceKey);
        if (!previous && sharedMigrationCache) { try { const hit = await sharedMigrationCache.match(sharedKey); previous = hit && await hit.json(); } catch {} }
        if (previous && (previous.address !== args.address || previous.result?.signature !== args.signature || !Number.isFinite(previous.at) || now() < previous.at || now() - previous.at > 3600000)) previous = null;
        let historical = await historicalMigrationReader(args.address, args.signature);
        if (historical && (!historical.instructionVerified || historical.transactionSucceeded !== true || historical.signature !== args.signature || !historical.instructions?.some(i => i.mint === args.address && typeof i.poolAddress === 'string'))) historical = null;
        const conflicting = value => value && !['unavailable','not_found'].includes(value.status) && value.instructionVerified !== true;
        const conflict = conflicting(previous?.result);
        if (!forceLive && (historical || conflict)) return json({ result: conflict ? { ...previous.result, historicalReceiptConflict: true } : historical, cached: true, providerReads: 0 });
        if (forceLive && historical) {
          const key = `live-reference:${referenceKey}`;
          if (pending.has(key)) { try { return json({ ...await pending.get(key), providerReads: 0 }); } catch { return json({ error: 'Live transaction recheck unavailable.' }, 503); } }
          if (!take(2, true)) return json({ error: 'Live RPC read budget is busy; the historical receipt remains available.' }, 429, { 'Retry-After': '60' });
          const job = (async () => {
            let live;
            try { live = await forensicReaders.verifyMigration(args.address, { signature: args.signature, transactionUrl: `https://explorer.solana.com/tx/${args.signature}`, provenance: 'submitted_reference' }); }
            catch { live = { status: 'unavailable', signature: args.signature, instructionVerified: false, detail: 'Live RPC transport unavailable.' }; }
            if (live.instructionVerified === true && (live.transactionSucceeded !== true || live.signature !== args.signature || !live.instructions?.some(i => i.mint === args.address && historical.instructions.some(h => h.poolAddress === i.poolAddress)))) live = { ...live, status: 'identity_mismatch', instructionVerified: false, detail: 'Live verification did not match the saved mint, signature and destination.' };
            const absent = ['unavailable','not_found'].includes(live.status);
            if (!absent) { previous = { address: args.address, at: now(), result: live }; referenceChecks.set(referenceKey, previous); trim(referenceChecks); if (sharedMigrationCache) { try { await sharedMigrationCache.put(sharedKey, Response.json(previous, { headers: { 'Cache-Control': 'public, max-age=3600' } })); } catch {} } }
            const fallback = absent && !conflicting(previous?.result);
            return { result: fallback ? { ...historical, liveCheck: { status: live.status, checkedAt: new Date(now()).toISOString(), source: live.source, transportAttempts: live.transportAttempts }, detail: historical.detail + ' The latest live RPC attempt did not return usable history; the original receipt timestamp is unchanged.' } : { ...live, verificationBasis: 'live_rpc', ...(conflicting(live) ? { historicalReceiptConflict: true } : {}) }, cached: !!fallback, providerReads: live.transportAttempts?.length ?? 2 };
          })(); pending.set(key, job);
          try { return json(await job); } finally { pending.delete(key); }
        }
      }
      if (url.pathname === '/api/raydium-pool' && !entry.report.facts.pools.some(pool => pool.address === args.poolAddress && pool.dex === 'raydium')) return json({ error: 'Select a Raydium AMM v4 pool from this mint’s returned CoinGecko sample.' }, 409);
      const map = isContext ? contexts : isWindow ? migrations : verifications;
      const key = `${url.pathname}:${args.reportId}${args.signature ? ':' + args.signature : ''}${args.poolAddress ? ':' + args.poolAddress : ''}`;
      const cached = map.get(key);
      if (!forceLive && cached && now() - cached.at < (isWindow ? 600000 : 120000)) return json({ result: cached.result, cached: true, providerReads: 0 });
      let record;
      if (isReference) record = { signature: args.signature, transactionUrl: `https://explorer.solana.com/tx/${args.signature}`, provenance: 'submitted_reference' };
      else if (url.pathname === '/api/migration-transaction') {
        record = migrations.get(`/api/migrations:${args.reportId}`)?.result.records?.find(row => row.signature === args.signature);
        if (!record) return json({ error: 'Select a migration report received for this mint in the current observation window.' }, 409);
      }
      if (pending.has(key)) {
        try { return json({ result: await pending.get(key), cached: true, providerReads: 0 }); }
        catch { return json({ error: 'The supplementary evidence check could not finish. No sample data was substituted.' }, 503); }
      }
      if (isWindow && streamActive) return json({ error: 'A migration observation is already in progress. Wait for it to finish.' }, 409);
      const isVerification = ['/api/migration-transaction', '/api/migration-reference', '/api/migration-reference-live'].includes(url.pathname);
      const cost = isContext || isVerification ? 2 : 1;
      if (!take(cost, true)) return json({ error: 'The supplementary-source limit is busy. Try again in a minute. The CoinGecko snapshot remains available.' }, 429, { 'Retry-After': '60' });
      if (isWindow) streamActive = true;
      const job = (async () => {
        const result = await (isContext ? forensicReaders.context(args.address) : isWindow ? forensicReaders.migrations(args.address)
          : isBoosts ? forensicReaders.boosts(args.address) : isRaydium ? forensicReaders.raydiumPool(args.address, args.poolAddress) : forensicReaders.verifyMigration(args.address, record));
        if (isReference) result.referenceProvenance = 'submitted_reference';
        if (url.pathname === '/api/raydium-pool-reference') result.poolProvenance = 'submitted_pool_reference';
        const unavailable = result.status === 'unavailable' || isContext && [result.account?.status, result.promotions?.status].includes('unavailable');
        if (!unavailable) { map.set(key, { at: now(), result }); trim(map); } return result;
      })();
      pending.set(key, job);
      try { const result = await job; return json({ result, cached: false, providerReads: isVerification ? result.transportAttempts?.length ?? cost : cost }); }
      catch { return json({ error: 'The supplementary evidence check could not finish. No sample data was substituted.' }, 503); }
      finally { pending.delete(key); if (isWindow) streamActive = false; }
    }
    const isResearch = url.pathname === '/api/research';
    const key = isResearch ? `mint:${args.address}` : `pool:${args.address}:${args.poolAddress}`;
    // A pool check must come from a real, recently returned sample.
    if (!isResearch) {
      const entry = await boundReport(args, url.origin);
      if (!entry || !entry.report.facts.pools.some(p => p.address === args.poolAddress)) return json({ error: 'This pool evidence binding expired or the pool is outside its sample.', code: 'report_expired' }, 409);
    }
    if (isResearch && !reports.has(args.address) && sharedReportCache) { try { const response = await sharedReportCache.match(reportKey(url.origin, 'mint-' + args.address)); const stored = response && await response.json(); if (stored?.report?.facts.address === args.address && Number.isFinite(stored.at) && now() >= stored.at && now() - stored.at <= 3600000) reports.set(args.address, stored); } catch {} }
    const cached = isResearch ? reports.get(args.address) : pools.get(key);
    if (cached && now() - cached.at < freshTtlMs) return json(isResearch ? envelope(cached.report, true) : { observation: cached.observation, cached: true, providerReads: 0 });
    if (pending.has(key)) {
      try { const result = await pending.get(key); return json(isResearch ? { ...result, cache: { ...result.cache, hit: true }, providerReads: 0 } : { ...result, cached: true, providerReads: 0 }); }
      catch { const saved = isResearch && await fallback(args.address, 'upstream_unavailable', url.origin); return saved ? json(saved) : json({ error: 'CoinGecko could not return usable evidence for this lookup. Try again after a short pause.' }, 503); }
    }
    if (!take(isResearch ? 3 : 1)) {
      const saved = isResearch && await fallback(args.address, 'rate_limit', url.origin);
      return saved ? json(saved) : json({ error: 'The shared lookup limit is busy. No verified snapshot is cached for this mint. Try again in a minute.', code: 'rate_limit' }, 429, { 'Retry-After': '60' });
    }
    const job = (async () => {
      if (isResearch) {
        const original = await researcher(args.address);
        const rateLimited = original.sources?.some(source => source.httpStatus === 429);
        if (rateLimited) { const saved = await fallback(args.address, 'rate_limit', url.origin); if (saved) return saved; }
        if (original.mode !== 'live' || original.facts.address !== args.address || original.coverage.available === 0) {
          const error = new Error('unavailable'); error.status = rateLimited ? 429 : 503; error.upstream = original.sources?.map(({ id, httpStatus }) => ({ id, httpStatus })); throw error;
        }
        // Source fingerprints and normalized facts are public; raw provider payloads are not.
        const report = { ...original, sources: original.sources.map(({ payload, ...source }) => source) };
        const entry = { report, at: now() }; reports.set(args.address, entry); trim(reports);
        reportVersions.set(report.id, entry); trim(reportVersions);
        // Persist only the sanitized, server-validated snapshot. A different
        // stateless Worker instance can bind the next read without trusting
        // client-supplied facts or weakening mint/pool membership checks.
        if (sharedReportCache) { try { await sharedReportCache.put(reportKey(url.origin, report.id), Response.json(entry, { headers: { 'Cache-Control': 'public, max-age=600' } })); await sharedReportCache.put(reportKey(url.origin, 'mint-' + args.address), Response.json(entry, { headers: { 'Cache-Control': 'public, max-age=3600' } })); } catch {} }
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
      const saved = isResearch && await fallback(args.address, error.status === 429 ? 'rate_limit' : 'upstream_unavailable', url.origin);
      if (saved) return json(saved);
      return json({ error: 'CoinGecko is temporarily unavailable. No verified snapshot is cached for this mint; try again shortly.', upstream: error.upstream, code: error.status === 429 ? 'rate_limit' : error.message === 'unavailable' ? 'sources_unavailable' : error.name === 'TypeError' ? 'transport_unavailable' : 'source_validation' }, error.status === 429 ? 429 : 503);
    }
    finally { pending.delete(key); }
  };
}
