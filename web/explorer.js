import { mountPriceChart } from './market-charts.js';
import { readLivePrice, livePriceFresh } from './live-price.js';
// All figures come from a returned snapshot. This view never invents AI output.
export const MIGRATION_EXAMPLE = Object.freeze({
  "mint": "3EjkXRVdvrkJ8TXnD2dB4xKLnsGBigErncxmhGynpump",
  "signature": "4qSVNzgDpZbq8uTSe3Ci4by94bVqwpRKkkkwzy8h26Jz9ZweD27nHunVCGwKmDn94tRxwJ2M1Xq3MaoKR6En3AnN",
  "destinationPool": "88k8YeesmECmFAdJRUD6Qz1YUcrmexH4cboatf4x7N4V",
  "chainTime": "2026-12-13T11:46:25.000Z"
});
const SOURCE_LABELS = Object.freeze({ E1: 'CoinGecko · Token metadata', E2: 'CoinGecko · Market data', E3: 'CoinGecko · Pool sample', C1: 'CoinGecko · Pool OHLCV', J1: 'Jupiter · Swap quotes', G1: 'RugCheck · Risk report', R1: 'Solana RPC · Mint account', R2: 'Solana RPC · Migration transaction', M1: 'PumpPortal · New migration reports', D1: 'DEX Screener · Promotion orders', B1: 'DEX Screener · Current boosts', R3: 'Solana RPC · Raydium account' });
export const sourceLabel = id => SOURCE_LABELS[id] ?? 'Source evidence';
const addressPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export function parseExplorerRoute(hash = '#explorer') {
  const value = hash.replace(/^#/, '');
  const [path, query = ''] = value.split('?');
  if (path !== 'explorer' || value.length > 512 || value.split('?').length > 2) throw new Error('This token report link is invalid.');
  const params = new URLSearchParams(query);
  if ([...params.keys()].some(key => !['mint','pool'].includes(key)) || ['mint','pool'].some(key => params.getAll(key).length > 1)) throw new Error('This report link contains unsupported or repeated fields.');
  const mint = params.get('mint'), pool = params.get('pool');
  if (mint !== null && !addressPattern.test(mint)) throw new Error('The shared mint address is invalid. Paste a complete Solana mint to continue.');
  if (pool !== null && (!mint || !addressPattern.test(pool))) throw new Error('The shared pool address is invalid or has no matching mint.');
  return { mint, pool };
}
export function explorerHash(mint, pool = '') {
  const params = new URLSearchParams({ mint }); if (pool) params.set('pool', pool);
  const hash = '#explorer?' + params;
  parseExplorerRoute(hash); // Never serialize arbitrary query fields or transaction references.
  return hash;
}
export function explorerShareUrl(pageUrl, mint, pool = '') {
  const url = new URL(pageUrl);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an HTTP or HTTPS workspace URL.');
  url.username = ''; url.password = ''; url.search = ''; url.hash = explorerHash(mint, pool);
  return url.href;
}
export function resolveChartPool(pools, requested = '', preferred = '') {
  if (requested) return { pool: pools.find(pool => pool.address === requested)?.address ?? '', missing: !pools.some(pool => pool.address === requested) };
  return { pool: pools.find(pool => pool.address === preferred)?.address ?? selectPools(pools, '', 'relevance')[0]?.address ?? '', missing: false };
}
export function poolLiquidityWarning(pool) {
  if (!String(pool.dex).toLowerCase().includes('clmm') || !Number.isFinite(pool.liquidityUsd) || pool.liquidityUsd < 100_000_000 || !Number.isFinite(pool.volume24hUsd) || pool.volume24hUsd < 0) return null;
  const ratio = pool.liquidityUsd / Math.max(1, pool.volume24hUsd);
  return ratio >= 100 ? { label: 'CLMM depth unverified', detail: `Reported liquidity is ${Math.round(ratio).toLocaleString('en-US')}× reported 24h volume (volume floor $1). Heuristic flag, not proof of spoofing. Active tick ranges and executable pool depth have not been established.` } : null;
}
export async function readWithReportRefresh(read, path, args, refresh) {
  try { return await read(path, args); } catch (error) {
    if (error.status !== 409) throw error;
    const fresh = await refresh();
    if (fresh?.report?.facts?.address !== args.address || !fresh.report.id) throw new Error('Refreshed evidence did not match this mint.');
    if (args.poolAddress && !fresh.report.facts.pools.some(pool => pool.address === args.poolAddress)) throw new Error('This pool is no longer in the latest returned sample. Other pool observations remain available.');
    return read(path, { ...args, reportId: fresh.report.id }); // Exactly one retry.
  }
}
export function selectPools(pools, query = '', sort = 'liquidity') {
  const selected = pools.filter(p => `${p.name} ${p.dex} ${p.address}`.toLowerCase().includes(query.toLowerCase()));
  if (sort === 'relevance') return selected.sort((a,b) => Number(!!poolLiquidityWarning(a)) - Number(!!poolLiquidityWarning(b)) || (b.volume24hUsd ?? -1) - (a.volume24hUsd ?? -1) || (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1));
  if (sort === 'name') return selected.sort((a, b) => a.name.localeCompare(b.name));
  const field = sort === 'volume' ? 'volume24hUsd' : 'liquidityUsd';
  return selected.sort((a, b) => (b[field] ?? -1) - (a[field] ?? -1));
}

// Presentation states distinguish an unrun check from a checked but inconclusive result.
export function migrationStatus({ verification, pending = false, observation, observing = false, error } = {}) {
  if (pending) return { label: 'Checking transaction', note: 'Reading and decoding the submitted transaction.', verified: false };
  if (verification?.instructionVerified === true) return { label: 'Verified PumpSwap migration', note: verification.verificationBasis === 'cached_finalized_rpc_receipt' ? `Verified from a cached finalized RPC receipt captured ${verification.receiptCapturedAt}. This is historical transaction evidence, not a live RPC reading.${verification.liveCheck ? ' Latest live recheck: ' + verification.liveCheck.status.replaceAll('_', ' ') + '.' : ''}` : 'A successful matching migration instruction was decoded.', verified: true };
  if (verification?.status === 'not_found') return { label: 'RPC history unavailable', note: 'This RPC did not return the submitted transaction. Migration remains unverified.', verified: false };
  if (verification) return { label: 'Migration not verified', note: verification.detail || 'The checked transaction did not establish a matching migration.', verified: false };
  if (error) return { label: 'Check unavailable', note: error, verified: false };
  if (observing) return { label: 'Observing new reports', note: 'This short window cannot retrieve past migrations.', verified: false };
  if (observation?.records?.length) return { label: 'Reported · needs verification', note: 'A provider report needs a matching successful transaction.', verified: false };
  if (observation) return { label: observation.status === 'unavailable' ? 'Observation unavailable' : 'No new report in window', note: 'A short observation window cannot rule out an earlier migration.', verified: false };
  return { label: 'Not checked', note: 'Run a transaction check to investigate migration. Market data alone does not establish it.', verified: false };
}

// A deterministic reading aid, not an AI conclusion or a safety model.
export function buildEvidenceBrief(report, { context, verification, quotes, cache } = {}) {
  const facts = report.facts, observations = [], unresolved = [];
  const add = (list, text, refs) => list.push({ text, refs });
  const sources = [...report.sources.map(s => ({ id: s.id, capturedAt: s.observedAt, sha256: s.sha256 })),
    context?.account?.source, verification?.source, quotes?.source].filter(Boolean)
    .map(s => ({ id: s.id, capturedAt: s.capturedAt, sha256: s.sha256 || null }));
  if (report.sources.some(s => s.id === 'E3' && s.status === 'available') && Number.isFinite(facts.sampledLiquidityUsd)) {
    const value = facts.sampledLiquidityUsd;
    const formatted = value > 0 && value < 1e-8 ? `${value.toExponential(4)} USD` : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value > 0 && value < .01 ? 8 : 2 }).format(value);
    add(observations, `${formatted} reported liquidity across ${facts.poolCount} returned pools. This is a pool sample, not executable depth.`, ['E3']);
  } else add(unresolved, 'The returned evidence does not establish sampled liquidity; missing data is not zero liquidity.', ['E3']);
  const flagged = facts.pools.filter(pool => poolLiquidityWarning(pool)).length;
  if (flagged) add(unresolved, `${flagged} returned CLMM pools show extreme reported liquidity/volume skew. Active tick ranges and executable depth remain unverified.`, ['E3']);
  const account = context?.account;
  if (account?.status === 'available' && account.address === facts.address && ['revoked','active'].includes(account.mintAuthority) && ['revoked','active'].includes(account.freezeAuthority)) {
    add(observations, `Mint authority: ${account.mintAuthority}. Freeze authority: ${account.freezeAuthority}. Issuer controls alone do not establish fraud.`, ['R1']);
  } else add(unresolved, 'Mint and freeze authority states are pending or unavailable.', account?.source ? ['R1'] : []);
  const match = verification?.transactionSucceeded === true && verification?.instructionVerified === true && verification.instructions?.some(i => i.mint === facts.address && facts.pools.some(p => p.address === i.poolAddress));
  if (match) add(observations, `A successful Pump.fun → PumpSwap migration matches this mint and a returned pool${verification.blockTime ? ' at ' + verification.blockTime : ''}.${verification.verificationBasis === 'cached_finalized_rpc_receipt' ? ' Cached finalized RPC receipt captured ' + verification.receiptCapturedAt + '; not a live RPC reading.' : ''} It does not explain later liquidity changes.`, ['R2','E3']);
  else add(unresolved, verification?.transactionSucceeded === true && verification?.instructionVerified === true && verification.instructions?.some(i => i.mint === facts.address) ? 'Historical migration is verified, but its destination was not returned in the current pool sample. Current pool corroboration remains unavailable.' : 'A matching migration has not been established by the current evidence. This does not establish a rug.', verification?.source ? ['R2'] : []);
  const sizes = [100,500,2500,10000];
  const rows = sizes.map(size => quotes?.rows?.find(r => r.usd === size));
  const available = rows.filter(r => r?.status === 'available' && r.outputMint === facts.address).length;
  const noRoute = rows.filter(r => r?.status === 'no_route').length;
  if (available) add(observations, `${available}/4 indicative Jupiter buy routes returned. Quotes are not executed fills; network fees are separate.`, ['J1']);
  if (available < 4) add(unresolved, `${noRoute} sizes returned no route; ${4 - available - noRoute} are pending or unavailable. These states remain distinct.`, quotes?.source ? ['J1'] : []);
  return { mint: facts.address, capturedAt: report.completedAt, cached: cache?.hit === true, stale: cache?.stale === true, observations, unresolved, sources };
}

export function evidenceBriefText(brief) {
  return ['MintLens · deterministic evidence brief', `Mint: ${brief.mint}`, `Market snapshot: ${brief.capturedAt}${brief.cached ? brief.stale ? ' · Cached snapshot (upstream fallback)' : ' · Cached snapshot' : ''}`,
    'Established observations:', ...brief.observations.map(row => `- ${row.text} [${row.refs.map(sourceLabel).join('; ')}]`),
    'Still unresolved:', ...brief.unresolved.map(row => `- ${row.text}${row.refs.length ? ' [' + row.refs.map(sourceLabel).join('; ') + ']' : ''}`),
    'Source capture times (not summary generation times):', ...brief.sources.map(s => `${sourceLabel(s.id)}: ${s.capturedAt || 'Not supplied'}${s.sha256 ? ' · SHA-256 ' + s.sha256 : ''}`),
    'Rules-based summary, not an AI investigation or a safety rating. SHA-256 binds captured content; it does not prove source truth.'].join('\n');
}

export function createExplorer(ui, { live, browserData = false, autoLoad = false, fetcher = fetch } = {}) {
  const { el, icon, button, pill, short, currency, date, external, copyText, toast } = ui;
  const state = { address: '', response: null, pending: false, error: '', tab: 'pools', view: 'overview', query: '', sort: 'relevance', pool: null, poolPending: false,
    context: null, contextPending: false, contextError: '', migration: null, migrationPending: false, migrationError: '', verification: null, verificationPending: false,
    migrationSignature: '', boosts: null, boostsPending: false, boostsError: '', raydium: null, raydiumPending: false, raydiumError: '', raydiumPool: '', raydiumOpen: false };
  let root, generation = 0, browserApi, started = false, chartDispose = () => {}, refreshPending = null, poolSelection = 0;
  Object.assign(state, { rugcheck: null, rugcheckPending: false, rugcheckError: '', history: null, historyPending: false, historyError: '', quotes: null, quotesPending: false, quotesError: '', chartPool: '', requestedPool: '', missingSharedPool: '' });
  const money = value => currency(value);
  const compactMoney = value => typeof value === 'number' && Math.abs(value) >= 1_000_000 ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(value) : money(value);
  const price = value => value === null || value === undefined ? 'Unknown' : value > 0 && value < 1e-8 ? `${value.toExponential(4)} USD` : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 8, minimumFractionDigits: 2 }).format(value);
  const watch = { active: false, status: 'idle', latest: null, samples: [], error: '', controller: null, clock: null };
  const watchLabels = { idle: 'Ready to watch', connecting: 'Connecting to CoinGecko', waiting_for_price: 'Waiting for a matching price update', price: 'Receiving provider updates', window_complete: 'Watch window complete', update_limit: 'Update limit reached', message_limit: 'Message limit reached', no_matching_update: 'No matching price update in this window', unavailable: 'Live source unavailable', disconnected: 'Connection ended', provider_rejected: 'Provider declined the subscription', cancelled: 'Watch stopped' };
  const liveTime = value => new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function stopLive() {
    watch.controller?.abort(); watch.controller = null; clearInterval(watch.clock); watch.clock = null;
    if (watch.active) { watch.active = false; watch.status = 'cancelled'; updateLivePanel(); }
  }
  globalThis.addEventListener?.('pagehide', stopLive);
  function updateLivePanel(event = null) {
    const panel = root?.querySelector('.live-price-panel'); if (!panel) return;
    const status = panel.querySelector('[data-live-status]');
    const stale = watch.latest && !livePriceFresh(watch.latest);
    const statusText = watch.error || (watch.active && stale ? 'Waiting for a newer provider update' : watchLabels[watch.status] ?? 'Watch ended');
    if (status.textContent !== statusText) status.textContent = statusText;
    status.className = 'badge' + (watch.active && watch.latest && !stale ? ' green' : '');
    const toggle = panel.querySelector('[data-live-toggle]'); toggle.textContent = watch.active ? 'Stop live watch' : 'Watch live · 30 seconds';
    const value = panel.querySelector('[data-live-price]'); value.textContent = watch.latest ? price(watch.latest.priceUsd) : 'Waiting for data';
    panel.querySelector('[data-live-updated]').textContent = watch.latest ? `Provider time ${liveTime(watch.latest.providerUpdatedAt)} · received ${liveTime(watch.latest.receivedAt)}` : 'A connection alone is not a price observation.';
    panel.querySelector('[data-live-updated]').title = watch.latest ? `Provider ${watch.latest.providerUpdatedAt}; received ${watch.latest.receivedAt}` : '';
    panel.querySelector('[data-live-count]').textContent = `${watch.samples.length ? Math.min(watch.samples.length, 6) : 0} recent received updates shown`;
    const fingerprint = watch.latest?.sha256 ?? '';
    if (panel.dataset.liveFingerprint !== fingerprint) {
      panel.dataset.liveFingerprint = fingerprint;
      panel.querySelector('[data-live-tape]').replaceChildren(...watch.samples.slice(0, 6).map(row => el('div', { class: 'live-update-chip' }, el('strong', { class: 'mono', text: price(row.priceUsd) }), el('time', { dateTime: row.providerUpdatedAt, title: row.providerUpdatedAt, text: liveTime(row.providerUpdatedAt) }))));
    }
    panel.querySelector('[data-live-receipt]').textContent = watch.latest ? `CoinGecko · OnchainSimpleTokenPrice\nMint ${watch.latest.address}\nProvider time ${watch.latest.providerUpdatedAt}\nReceived ${watch.latest.receivedAt}\nNormalized update SHA-256 ${watch.latest.sha256}` : 'No matching update has been received.';
    if (event && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const previous = watch.samples[1]; const up = previous && event.priceUsd > previous.priceUsd, down = previous && event.priceUsd < previous.priceUsd;
      value.getAnimations?.().forEach(animation => animation.cancel());
      value.animate?.([{ backgroundColor: up ? '#174332' : down ? '#48222d' : '#183441' }, { backgroundColor: 'transparent' }], { duration: 500 });
    }
  }
  async function startLive() {
    if (!state.response?.capabilities?.livePrice || state.pending || watch.active) return;
    stopLive(); const controller = new AbortController(), report = state.response.report;
    Object.assign(watch, { controller, active: true, status: 'connecting', latest: null, samples: [], error: '' }); updateLivePanel();
    watch.clock = setInterval(() => { if (!ui.isActive() || document.hidden) stopLive(); else updateLivePanel(); }, 1000);
    try {
      const response = await fetcher('/api/live-price', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: report.facts.address, reportId: report.id }), signal: controller.signal });
      await readLivePrice(response, report.facts.address, event => {
        if (watch.controller !== controller || controller.signal.aborted) return;
        if (event.kind === 'price') { watch.latest = event; watch.samples.unshift(event); watch.samples = watch.samples.slice(0, 6); watch.status = 'price'; }
        else { watch.status = event.status; if (event.kind === 'ended') watch.active = false; }
        updateLivePanel(event.kind === 'price' ? event : null);
      });
    } catch (error) { if (watch.controller === controller && !controller.signal.aborted) { watch.error = error.message; watch.status = 'unavailable'; } }
    finally { if (watch.controller === controller) { watch.active = false; watch.controller = null; clearInterval(watch.clock); watch.clock = null; updateLivePanel(); } }
  }
  function livePricePanel(report) {
    const panel = el('section', { class: 'card live-price-panel', 'aria-label': 'Live token price watch' },
      el('div', { class: 'row' }, el('div', {}, el('p', { class: 'eyebrow', text: 'CoinGecko · live market watch' }), el('h2', { text: report.facts.symbol + ' · streamed token price' })), el('span', { 'data-live-status': '', class: 'badge', role: 'status' })),
      el('div', { class: 'live-price-main' }, tokenAvatar({ symbol: report.facts.symbol, imageUrl: report.facts.imageUrl }), el('strong', { class: 'live-price-value mono', 'data-live-price': '', text: 'Waiting for data' }),
        el('button', { type: 'button', class: 'btn primary', 'data-live-toggle': '', disabled: state.pending, onClick: () => watch.active ? stopLive() : startLive(), text: 'Watch live · 30 seconds' })),
      el('p', { class: 'small muted', 'data-live-updated': '' }), el('p', { class: 'small muted', text: 'Starts a bounded provider stream. This live price stays separate from the captured report, candles and quote comparison below. No swap is executed.' }),
      el('div', { class: 'live-update-tape', 'data-live-tape': '', 'aria-label': 'Recent received live prices' }), el('p', { class: 'small muted', 'data-live-count': '' }),
      el('details', {}, el('summary', { text: 'Inspect latest streamed update' }), el('pre', { 'data-live-receipt': '' })));
    return panel;
  }
  const post = async (path, body) => {
    let response;
    if (browserData) {
      // The public keyless API supports browser requests. No credentials or local
      // agent state enter this transport, and the same bounded checks are reused.
      if (!browserApi) { const { createPublicResearchApi } = await import('./public-api.mjs'); browserApi = createPublicResearchApi({ clientOrigin: location.origin }); }
      response = await browserApi(new Request(location.origin + path, { method: 'POST', headers: { Origin: location.origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    } else response = await fetcher(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json(); if (!response.ok) throw Object.assign(new Error(data.error || 'This lookup is unavailable.'), { status: response.status, code: data.code }); return data;
  };
  async function boundPost(path, args) {
    const request = generation;
    return readWithReportRefresh(post, path, args, async () => {
      if (request !== generation || state.response?.report.facts.address !== args.address) throw new Error('The selected mint changed.');
      if (state.response.report.id !== args.reportId) return state.response;
      if (!refreshPending || refreshPending.address !== args.address) {
        const job = post('/api/research', { address: args.address }).then(fresh => {
          if (request === generation && fresh.report?.facts.address === args.address) { state.response = fresh; if (ui.isActive()) render(root); }
          return fresh;
        });
        refreshPending = { address: args.address, promise: job };
        job.finally(() => { if (refreshPending?.promise === job) refreshPending = null; }).catch(() => {});
      }
      return refreshPending.promise;
    });
  }
  function tokenAvatar(token, fallback = 'T') {
    const avatar = el('span', { class: 'token-emblem', 'aria-hidden': 'true' }, el('span', { text: String(token?.symbol || fallback).slice(0,2).toUpperCase() }));
    if (token?.imageUrl) avatar.append(el('img', { src: token.imageUrl, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onError: event => event.target.remove() }));
    return avatar;
  }
  async function lookup(address, signature = '', { requestedPool = '', fromRoute = false } = {}) {
    if (state.pending && !fromRoute || !live) return;
    stopLive(); Object.assign(watch, { latest: null, samples: [], status: 'idle', error: '' });
    const request = ++generation;
    state.requestedPool = requestedPool; state.missingSharedPool = ''; started = true;
    Object.assign(state, { rugcheck: null, rugcheckError: '', rugcheckPending: false, history: null, historyError: '', historyPending: false, quotes: null, quotesError: '', quotesPending: false, chartPool: '' });
    poolSelection++; state.address = address.trim(); state.error = ''; state.pending = true; state.pool = null; state.view = 'overview';
    // A previous mint must never appear to be a result for a new or failed mint.
    if (state.response?.report.facts.address !== state.address) state.response = null;
    state.context = null; state.contextError = ''; state.contextPending = false; state.migration = null; state.migrationError = ''; state.migrationPending = false; state.verification = null; state.verificationPending = false;
    state.migrationSignature = signature; state.boosts = null; state.boostsError = ''; state.boostsPending = false; state.raydium = null; state.raydiumPending = false; state.raydiumError = ''; state.raydiumPool = ''; state.raydiumOpen = false;
    render(root);
    try { const data = await post('/api/research', { address: state.address }); if (request !== generation) return; state.response = data; state.query = ''; state.tab = 'pools'; }
    catch (error) { if (request === generation) state.error = error.message; }
    finally { if (request === generation) { state.pending = false; if (ui.isActive()) { render(root); if (state.error) root.querySelector('#lookup-error')?.focus(); else root.querySelector('#token-title')?.focus({ preventScroll: true }); } } }
    if (!state.error && request === generation) {
      const selected = resolveChartPool(state.response.report.facts.pools, requestedPool, signature === MIGRATION_EXAMPLE.signature && address === MIGRATION_EXAMPLE.mint ? MIGRATION_EXAMPLE.destinationPool : '');
      state.chartPool = selected.pool; state.missingSharedPool = selected.missing ? requestedPool : '';
      if (ui.isActive()) ui.onSelection?.(state.response.report.facts.address, state.chartPool || state.missingSharedPool, { replace: fromRoute });
      await Promise.allSettled([extraCheck('context', '/api/context'), extraCheck('rugcheck', '/api/rugcheck'), ...(state.chartPool ? [extraCheck('history', '/api/history')] : []), extraCheck('quotes', '/api/quotes'), ...(signature ? [extraCheck('verification', '/api/migration-reference', signature)] : [])]);
    }
  }
  async function extraCheck(kind, path, signature) {
    if (state[`${kind}Pending`] || !state.response || state.pending) return;
    const report = state.response.report, request = generation, historyPool = state.chartPool, historySelection = poolSelection;
    const errorKey = ['history', 'quotes', 'rugcheck'].includes(kind) ? `${kind}Error` : kind === 'context' ? 'contextError' : kind === 'boosts' ? 'boostsError' : kind === 'raydium' ? 'raydiumError' : 'migrationError';
    state[`${kind}Pending`] = true; state[errorKey] = '';
    if (ui.isActive()) render(root);
    try {
      if (kind === 'quotes') {
        let combined;
        for (const size of ['100','500','2500','10000']) {
          if (request !== generation) break;
          const result = await boundPost(path, { address: report.facts.address, reportId: report.id, size });
          combined = { ...result, result: { ...result.result, source: { ...result.result.source, sha256: null, hashScope: 'Raw quote payload fingerprints are recorded separately on each row.' }, rows: [...(combined?.result?.rows ?? []), ...result.result.rows] } };
          if (request === generation) { state.quotes = combined; if (ui.isActive()) render(root); }
        }
      } else {
        const result = await boundPost(path, { address: report.facts.address, reportId: report.id, ...(signature ? { signature } : {}), ...(kind === 'raydium' ? { poolAddress: state.raydiumPool } : kind === 'history' ? { poolAddress: state.chartPool } : {}) });
        if (request === generation && (kind !== 'history' || historyPool === state.chartPool && historySelection === poolSelection)) state[kind] = result;
      }
    } catch (error) { if (request === generation && (kind !== 'history' || historyPool === state.chartPool && historySelection === poolSelection)) state[errorKey] = error.message; }
    finally { if (request === generation && (kind !== 'history' || historyPool === state.chartPool && historySelection === poolSelection)) { state[`${kind}Pending`] = false; if (ui.isActive()) render(root); } }
  }
  function sourceRef(id) { return button(sourceLabel(id).split(' · ')[1], () => {
    state.view = 'sources'; render(root);
    const receipt = [...root.querySelectorAll('.receipt-index details')].find(node => node.dataset.source === id);
    if (receipt) { for (let parent = receipt.parentElement; parent; parent = parent.parentElement) if (parent.tagName === 'DETAILS') parent.open = true; receipt.open = true; receipt.querySelector('summary').focus(); receipt.scrollIntoView({ block: 'center' }); }
  }, 'source-ref'); }
  function evidenceBrief(report) {
    const brief = buildEvidenceBrief(report, { context: state.context?.result, verification: state.verificationPending ? null : state.verification?.result, quotes: state.quotes?.result, cache: state.response.cache });
    const list = (title, rows, empty) => el('div', {}, el('h3', { text: title }), rows.length ? el('ul', {}, ...rows.map(row => el('li', {}, el('span', { text: row.text }), ...row.refs.map(sourceRef)))) : el('p', { class: 'small muted', text: empty }));
    const established = brief.observations.find(row => row.refs.includes('R2')) ?? brief.observations[0];
    const historicalMatch = established?.refs.includes('R2');
    const establishedText = historicalMatch ? 'A successful Pump.fun → PumpSwap migration matches this mint and a returned pool. Later liquidity changes remain unexplained.' : established?.text;
    const unresolved = brief.unresolved[0];
    const migrationNext = unresolved?.refs.includes('R2') || /migration/i.test(unresolved?.text ?? '');
    const review = () => {
      state.view = migrationNext ? 'checks' : 'markets';
      render(root);
      const panel = root.querySelector(migrationNext ? '.migration-trail' : '.results-panel');
      if (panel?.closest('details')) panel.closest('details').open = true;
      panel?.focus({ preventScroll: true }); panel?.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    return el('section', { class: 'card evidence-brief', 'aria-labelledby': 'brief-title' },
      el('div', { class: 'schema-card-heading' }, el('div', {}, el('h2', { id: 'brief-title', text: 'At a glance' }), el('p', { class: 'small muted', text: 'Rules-based evidence summary · not an AI verdict or safety rating' })), button('Copy brief', () => copyText(evidenceBriefText(brief)), '', 'copy')),
      el('div', { class: 'brief-overview' },
        el('div', {}, el('h3', { text: 'Established' }), el('p', { text: establishedText ?? 'Waiting for returned observations.' }), historicalMatch ? el('p', { class: 'small muted', text: state.verification?.result?.verificationBasis === 'cached_finalized_rpc_receipt' ? `Historical receipt · captured ${date(state.verification.result.receiptCapturedAt)}` : 'Historical transaction evidence', title: state.verification?.result?.receiptCapturedAt ?? '' }) : null, ...(established?.refs ?? []).map(sourceRef)),
        el('div', {}, el('h3', { text: 'Still unresolved' }), el('p', { text: unresolved?.text ?? 'Token safety and the cause of later liquidity changes remain outside these checks.' }), ...(unresolved?.refs ?? []).map(sourceRef)),
        el('div', { class: 'brief-next' }, el('h3', { text: 'Next useful check' }), el('p', { text: migrationNext ? 'Inspect the transaction match and its original capture time.' : 'Choose a pool to inspect its own candles, checked metrics and source receipts.' }), button(migrationNext ? 'Review migration evidence' : 'Review pools', review))),
      el('details', { id: 'brief-details', class: 'brief-details' }, el('summary', { text: `All observations & limits · ${brief.observations.length} established · ${brief.unresolved.length} unresolved` }),
        el('div', { class: 'brief-columns' }, list('Established observations', brief.observations, 'Waiting for returned observations.'), list('Still unresolved', brief.unresolved, 'Listed checks returned; token safety and the cause of later liquidity changes remain outside this summary.'))),
      el('details', { id: 'report-terms', class: 'report-terms' }, el('summary', { text: 'Terms used in this report' }), el('dl', {}, ...[
        ['Pool sample', 'The pools returned by the provider’s first page. This is not the whole market.'],
        ['Mint authority', 'Permission to create more tokens. Revoked means that permission was removed; it does not establish token safety.'],
        ['Freeze authority', 'Permission to freeze individual token accounts. Its presence or removal alone does not establish fraud or safety.'],
        ['CLMM', 'A concentrated-liquidity pool. Liquidity is allocated to price ranges; reported total balances do not establish how much can trade at the current price.'],
        ['Indicative route impact', 'Jupiter’s quoted price impact for a proposed trade size. This is not an executed trade, and network fees are separate.'],
        ['Source receipt & fingerprint', 'A receipt identifies the provider, request and capture time. Its SHA-256 fingerprint identifies the captured content; it does not certify that the provider is correct.']
      ].map(([term, meaning]) => el('div', {}, el('dt', { text: term }), el('dd', { text: meaning }))))));
  }
  function metric(label, value, ref, note, exact = value) { return el('div', { class: 'metric' }, el('div', { class: 'metric-label' }, el('span', { text: label }), sourceRef(ref)), el('strong', { text: value, title: exact }), exact !== value ? el('span', { class: 'sr-only', text: `Exact reported value ${exact}.` }) : null, el('span', { class: 'small muted', text: note })); }
  function download() {
    const report = state.response.report;
    const captured = { ...report, supplementaryEvidence: { rugcheck: state.rugcheck, history: state.history, quotes: state.quotes, context: state.context, migration: state.migration, verification: state.verification, boosts: state.boosts, raydium: state.raydium }, integrityScope: 'The report integrity field covers the original CoinGecko snapshot; supplementary sources carry their own response fingerprints.' };
    const url = URL.createObjectURL(new Blob([JSON.stringify(captured, null, 2)], { type: 'application/json' }));
    const link = el('a', { href: url, download: `mintlens-${report.facts.address}-${report.completedAt.slice(0, 10)}.json` }); link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Snapshot downloaded.');
  }
  async function inspect(pool) {
    if (!live || state.pending || !state.response) return;
    const request = generation, selection = ++poolSelection, address = state.response.report.facts.address;
    state.chartPool = pool.address; state.requestedPool = pool.address; state.missingSharedPool = ''; state.pool = null; state.poolError = ''; state.history = null; state.historyError = ''; state.poolPending = true; state.historyPending = true;
    if (ui.isActive()) ui.onSelection?.(address, pool.address);
    render(root);
    if (window.matchMedia('(max-width: 1099px)').matches) root.querySelector('.market-panels')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    const args = { address, poolAddress: pool.address, reportId: state.response.report.id };
    const current = () => request === generation && selection === poolSelection;
    await Promise.allSettled([
      boundPost('/api/pool', args).then(result => { if (current()) state.pool = result; }).catch(error => { if (current()) state.poolError = error.message; }).finally(() => { if (current()) { state.poolPending = false; if (ui.isActive()) render(root); } }),
      boundPost('/api/history', args).then(result => { if (current()) state.history = result; }).catch(error => { if (current()) state.historyError = error.message; }).finally(() => { if (current()) { state.historyPending = false; if (ui.isActive()) render(root); } })
    ]);
  }
  async function open(target, hash = '#explorer') {
    root = target;
    let selection;
    try { selection = parseExplorerRoute(hash); }
    catch (error) {
      stopLive();
      generation++; poolSelection++; started = true;
      state.response = null; state.pending = false; state.address = ''; state.error = error.message;
      for (const kind of ['context','history','quotes','rugcheck','migration','verification','boosts','raydium','pool']) state[kind + 'Pending'] = false;
      render(target); return;
    }
    if (!selection.mint) {
      render(target);
      if (!state.pending && state.response) ui.onSelection?.(state.response.report.facts.address, state.chartPool || state.missingSharedPool, { replace: true });
      return;
    }
    started = true;
    if (!live) { state.error = 'Live token links require the published site or local workspace. Recorded investigations remain available.'; render(target); return; }
    if (state.pending && state.address === selection.mint && state.requestedPool === (selection.pool ?? '')) { render(target); return; }
    if (!state.pending && state.response?.report.facts.address === selection.mint) {
      const selected = resolveChartPool(state.response.report.facts.pools, selection.pool ?? '', state.chartPool);
      if (selected.missing) {
        poolSelection++; state.requestedPool = selection.pool; state.chartPool = ''; state.missingSharedPool = selection.pool; state.history = null; state.historyPending = false; state.pool = null; state.poolPending = false;
        render(target); return;
      }
      state.missingSharedPool = ''; render(target);
      if (selected.pool && selected.pool !== state.chartPool) await inspect(state.response.report.facts.pools.find(pool => pool.address === selected.pool));
      return;
    }
    render(target);
    await lookup(selection.mint, selection.mint === MIGRATION_EXAMPLE.mint ? MIGRATION_EXAMPLE.signature : '', { requestedPool: selection.pool ?? '', fromRoute: true });
  }
  function poolsView(report) {
    const body = el('div', { id: 'pool-rows' });
    const search = el('input', { type: 'search', value: state.query, placeholder: 'Filter pools or venues', 'aria-label': 'Filter returned pools', onInput: e => { state.query = e.target.value; rows(); } });
    const sort = el('select', { 'aria-label': 'Sort returned pools', onChange: e => { state.sort = e.target.value; rows(); } }, ...[['relevance', 'Activity first · flagged pools last'], ['liquidity', 'Reported liquidity: high to low'], ['volume', 'Volume: high to low'], ['name', 'Pool name']].map(([value, text]) => el('option', { value, text })));
    sort.value = state.sort;
    function rows() {
      const pools = selectPools(report.facts.pools, state.query, state.sort);
      body.replaceChildren(pools.length ? el('div', { class: 'pool-list', role: 'list', 'aria-label': 'Returned pool observations' }, ...pools.map(pool => {
        const warning = poolLiquidityWarning(pool), active = pool.address === state.chartPool;
        return el('article', { class: 'pool-row' + (active ? ' is-active' : ''), role: 'listitem', 'data-pool-address': pool.address },
          el('div', { class: 'pool-row-top' }, el('div', { class: 'pool-identity' }, el('div', { class: 'pool-emblems' }, tokenAvatar(pool.baseToken, pool.name.split('/')[0]), tokenAvatar(pool.quoteToken, pool.name.split('/')[1]?.trim())), el('div', {}, el('strong', { text: pool.name }), el('span', { class: 'pool-sub', text: humanDex(pool.dex) }), el('code', { class: 'small muted', text: short(pool.address), title: pool.address }))),
            el('button', { type: 'button', class: 'btn small', 'data-pool': pool.address, 'aria-pressed': String(active), onClick: () => inspect(pool), text: active && state.poolPending ? 'Checking…' : 'Check pool' })),
          warning ? el('details', { class: 'pool-warning' }, el('summary', { text: warning.label }), el('p', { class: 'small muted', text: warning.detail })) : null,
          el('dl', { class: 'pool-row-metrics' }, ...[['Reported liquidity', money(pool.liquidityUsd)], ['24h volume', money(pool.volume24hUsd)], ['Token price', price(pool.priceUsd)]].map(([label,value]) => el('div', {}, el('dt', { text: label }), el('dd', { class: 'mono', text: value })))));
      }))
        : el('div', { class: 'empty' }, el('h3', { text: 'No matching pools' }), el('p', { text: report.facts.poolCount ? 'Try another pool name or venue.' : 'The provider did not return usable pools for this mint.' })));
    }
    rows();
    return el('div', {}, el('div', { class: 'panel-toolbar' }, search, sort), body, el('p', { class: 'panel-note', text: `${report.facts.poolCount} pools in the returned first page. This sample is not the whole market. USD liquidity does not establish withdrawals or executable depth.` }));
  }
  const humanDex = text => String(text ?? 'Unknown venue').replaceAll('-', ' ');
  function checksView(report) {
    return el('div', { class: 'check-list' }, ...report.checks.map(check => el('article', { class: 'check-row' }, el('div', { class: `check-icon ${check.status}` }, icon(check.status === 'unknown' ? 'question' : check.status === 'attention' ? 'shield' : 'check', 18)),
      el('div', {}, el('div', { class: 'row' }, el('h3', { text: check.title }), pill(check.status === 'attention' ? 'Review' : check.status === 'unknown' ? 'Unknown' : 'Reported', check.status === 'attention' ? 'amber' : 'neutral')), el('p', { class: 'muted', text: check.detail })), sourceRef(check.evidence))),
      el('p', { class: 'panel-note', text: 'Deterministic checks of provider data. These checks do not certify safety or provide an AI verdict.' }));
  }
  function sourcesView(report) {
    return el('div', { class: 'source-list' }, ...report.sources.map(source => el('article', { class: 'source-card', id: `explorer-source-${source.id}`, tabIndex: '-1' }, el('div', { class: 'row' }, el('h3', { text: sourceLabel(source.id) }), pill(source.status, source.status === 'available' ? 'green' : 'amber')),
      el('p', { class: 'small muted', text: `Retrieved ${date(source.observedAt)}` }), el('code', { text: source.endpoint }),
      el('details', {}, el('summary', { text: 'Response fingerprint' }), el('code', { text: source.sha256 ?? 'Unavailable' })), external('Open token on GeckoTerminal', source.url))), el('p', { class: 'panel-note', text: 'Retrieval time is not a provider freshness guarantee. Missing fields remain unknown.' }));
  }
  function receipt(source) {
    if (!source) return null;
    return el('details', { class: 'forensic-receipt' }, el('summary', { text: sourceLabel(source.id) + ' · Source receipt' }),
      el('p', { class: 'small muted', text: `Retrieved ${date(source.capturedAt)}` }), el('code', { text: source.endpoint }),
      el('p', { class: 'small', text: source.sha256 ? `SHA-256 ${source.sha256}` : 'No validated response fingerprint available.' }), external('Open source reference', source.url));
  }
  function forensicPanels() {
    const context = state.context?.result, account = context?.account, promotion = context?.promotions;
    const boosts = state.boosts?.result, raydium = state.raydium?.result;
    const orderCount = promotion?.orders?.length, paidCount = promotion?.orders?.filter(order => order.status === 'approved').length ?? 0;
    const migration = state.migration?.result, verification = state.verification?.result;
    const verified = !state.verificationPending && verification?.instructionVerified === true;
    const contextLabel = state.contextPending ? 'Fetching live evidence…' : state.contextError ? 'Unavailable' : account?.status === 'available' ? 'Confirmed account' : account?.status === 'not_found' ? 'Account not found' : 'RPC unavailable';
    const promotionLabel = state.contextPending ? 'Fetching live evidence…' : state.contextError || !promotion || promotion.status === 'unavailable' ? 'Unavailable'
      : paidCount || boosts?.activeBoostUnits > 0 ? 'Paid promotion recorded' : promotion.status === 'partial' ? 'Partial order response' : orderCount ? 'Order records returned' : 'No order records returned';
    const migrationLabel = state.migrationPending ? 'Observing for 10 seconds…' : verified ? 'Verified PumpSwap migration'
      : migration?.records?.length ? 'Migration reported · unverified' : migration ? migration.status === 'unavailable' ? 'Observation unavailable' : 'No matching reports in window' : 'Not established';
    const details = verified ? 'A successful Solana transaction contains a matching Pump.fun migrate instruction, this mint and its PumpSwap destination. This confirms the operation, without establishing token safety or the cause of every liquidity change.'
      : migration?.records?.length ? 'PumpPortal reported a migration for this mint. Verify the saved signature against Solana RPC before treating the migration as confirmed.'
      : 'Missing bonding-curve liquidity does not establish a rug. Pool presence alone does not verify migration. A short PumpPortal window can capture new migration reports; earlier history remains unknown.';
    const unavailable = 'The live source could not be reached or validated. No sample values were substituted.';
    return el('section', { class: 'forensic-section', 'aria-label': 'Live forensic evidence' },
      el('div', { class: 'forensic-heading' }, el('h2', { text: 'Forensic evidence' }), el('span', { class: 'small muted', text: 'Independent, read-only source checks' })),
      el('article', { class: 'card mint-account', 'aria-busy': String(state.contextPending) },
        el('div', { class: 'row' }, el('h3', { text: 'Solana RPC · Mint account' }), pill(contextLabel, account?.status === 'available' ? 'green' : 'neutral')),
        account?.status === 'available' ? el('p', { class: 'small', text: `Confirmed slot ${account.slot} · Mint authority ${account.mintAuthority} · Freeze authority ${account.freezeAuthority} · ${account.decimals} decimals` })
          : el('p', { class: 'small muted', text: state.contextPending ? 'Checking the exact mint account on Solana mainnet.' : state.contextError || account?.detail || unavailable }), receipt(account?.source)),
      el('div', { class: 'forensic-grid' },
        el('article', { class: 'card forensic-card', 'aria-busy': String(state.migrationPending || state.verificationPending) },
          el('h3', { text: 'Migration Evidence' }), pill(migrationLabel, verified ? 'green' : 'neutral'), el('p', { text: details }),
          migration ? el('p', { class: 'small muted', text: `Window ${migration.window.since} – ${migration.window.until} · ${migration.acknowledgedAt ? 'Subscription acknowledged' : 'Subscription not acknowledged'}. ${migration.records.length} matching provider reports. No reports cannot rule out an earlier migration.` }) : null,
          !migration ? el('button', { type: 'button', class: 'btn', disabled: state.pending || state.migrationPending, onClick: () => extraCheck('migration', '/api/migrations'), text: state.migrationPending ? 'Observing…' : 'Observe migration reports' }) : null,
          ...(migration?.records ?? []).map(record => el('div', { class: 'migration-record' }, el('code', { text: short(record.signature) }), external('View reported transaction', record.transactionUrl),
            el('button', { type: 'button', class: 'btn', disabled: state.pending || state.verificationPending, onClick: () => extraCheck('verification', '/api/migration-transaction', record.signature), text: state.verificationPending ? 'Checking transaction…' : 'Verify migration transaction' }))),
          el('details', { ...(state.migrationSignature ? { open: '' } : {}) }, el('summary', { text: 'Check a historical migration' }),
            el('form', { class: 'historical-form', onSubmit: event => { event.preventDefault(); extraCheck('verification', '/api/migration-reference', state.migrationSignature); } },
              el('label', { for: 'migration-signature', text: 'Migration transaction signature' }),
              el('input', { id: 'migration-signature', class: 'mono', type: 'text', value: state.migrationSignature, autoComplete: 'off', spellcheck: 'false', placeholder: 'Paste a Solana transaction signature', onInput: event => { state.migrationSignature = event.target.value.trim(); } }),
              el('button', { type: 'submit', class: 'btn', disabled: state.pending || state.verificationPending, text: state.verificationPending ? 'Checking transaction…' : 'Verify historical transaction' })),
            el('p', { class: 'small muted', text: 'A submitted reference is unverified until RPC confirms a matching migration for this mint. This check does not require a future PumpPortal event.' })),
          verification ? el('div', { class: 'verification-result', role: 'status' }, el('strong', { text: verified ? 'Matching migration instruction confirmed' : `RPC result: ${verification.status.replaceAll('_', ' ')}` }),
            el('p', { class: 'small', text: verification.detail }), verification.blockTime ? el('p', { class: 'small', text: `Chain time ${verification.blockTime} · Slot ${verification.slot}` }) : null,
            ...verification.instructions?.map(item => el('p', { class: 'small mono', text: `Destination pool ${item.poolAddress}` })) ?? [], verification.verificationBasis === 'cached_finalized_rpc_receipt' ? el('p', { class: 'small muted', text: migrationStatus({ verification }).note }) : null, receipt(verification.source)) : null,
          state.migrationError ? el('p', { class: 'field-error', role: 'alert', text: state.migrationError }) : null,
          receipt(migration?.source), raydiumPanel(), el('details', {}, el('summary', { text: 'Verification coverage' }), el('p', { class: 'small muted', text: 'The migration decoder checks Pump.fun → PumpSwap. The separate Raydium AMM v4 check validates its pool account and mint relationship; it cannot establish the origin of its liquidity. A provider report or successful transaction alone is not a verified migration.' }))),
        el('article', { class: 'card forensic-card', 'aria-busy': String(state.contextPending) },
          el('h3', { text: 'DEX Screener Context' }), pill(promotionLabel),
          el('p', { text: state.contextPending ? 'Reading current promotion-order records for this exact mint.' : state.contextError || !promotion || promotion.status === 'unavailable' ? unavailable
            : paidCount ? `${paidCount} approved promotion order${paidCount === 1 ? '' : 's'} recorded by DEX Screener. The payer is not identified; this does not establish developer payment, organic demand or fraud.`
            : promotion.status === 'partial' ? 'Some records could not be validated. The usable subset cannot establish that no promotion orders exist.'
            : orderCount ? 'The provider returned order records. Pending, cancelled or rejected orders do not establish an approved promotion.'
            : 'The orders endpoint returned an empty list. This does not establish an organic launch or rule out promotions elsewhere.' }),
          ...(promotion?.orders ?? []).slice(0, 6).map(order => el('div', { class: 'promotion-row' }, el('span', { text: order.type }), pill(order.status ?? 'Status unknown'))),
          orderCount > 6 ? el('details', {}, el('summary', { text: `More order records (${orderCount - 6})` }), ...promotion.orders.slice(6).map(order => el('div', { class: 'promotion-row' }, el('span', { text: order.type }), pill(order.status ?? 'Status unknown')))) : null,
          promotion?.status === 'partial' ? el('p', { class: 'small muted', text: 'Some provider records were invalid and excluded. Coverage is partial.' }) : null,
          el('button', { type: 'button', class: 'btn', disabled: state.pending || state.boostsPending, onClick: () => extraCheck('boosts', '/api/boosts'), text: state.boostsPending ? 'Checking boosts…' : 'Check current boosts' }),
          boosts ? el('div', { class: 'boost-result', role: 'status' }, el('strong', { text: boosts.status === 'unavailable' ? 'Boost source unavailable' : boosts.disagreement ? 'Boost readings disagree' : boosts.activeBoostUnits === null ? 'Active boost count unknown' : `${boosts.activeBoostUnits} active boost units reported` }),
            el('p', { class: 'small muted', text: boosts.disagreement ? 'Returned pools disagree. No single count was selected.' : boosts.scope || boosts.detail }), receipt(boosts.source)) : null,
          state.boostsError ? el('p', { class: 'field-error', role: 'alert', text: state.boostsError }) : null,
          el('p', { class: 'small muted', text: 'Order records and current boosts are separate observations. The public API does not document a complete historical archive; all-time coverage remains unknown.' }), receipt(promotion?.source))),
      state.contextError ? el('button', { type: 'button', class: 'btn', disabled: state.contextPending || state.pending, onClick: () => extraCheck('context', '/api/context'), text: 'Retry supplementary checks' }) : null);
    function raydiumPanel() {
      const pools = state.response.report.facts.pools.filter(pool => pool.dex === 'raydium');
      if (!state.raydiumPool && pools.length) state.raydiumPool = pools[0].address;
      return el('details', { ...(state.raydiumOpen ? { open: '' } : {}), onToggle: event => { state.raydiumOpen = event.target.open; } }, el('summary', { text: 'Check a Raydium pool account' }),
        pools.length ? el('div', { class: 'historical-form' }, el('label', { for: 'raydium-pool', text: 'Returned Raydium AMM v4 pool' }),
          el('select', { id: 'raydium-pool', onChange: event => { state.raydiumPool = event.target.value; state.raydium = null; render(root); root.querySelector('#raydium-pool')?.focus(); } }, ...pools.map(pool => el('option', { value: pool.address, selected: pool.address === state.raydiumPool, text: `${pool.name} · ${short(pool.address)}` }))),
          el('button', { type: 'button', class: 'btn', disabled: state.pending || state.raydiumPending, onClick: () => extraCheck('raydium', '/api/raydium-pool'), text: state.raydiumPending ? 'Checking pool account…' : 'Verify Raydium pool account' }))
          : el('p', { class: 'small muted', text: 'No Raydium AMM v4 pool was returned in this CoinGecko first-page sample. Other pools and Raydium versions remain outside this check.' }),
        el('form', { class: 'historical-form', onSubmit: event => { event.preventDefault(); extraCheck('raydium', '/api/raydium-pool-reference'); } },
          el('label', { for: 'raydium-reference', text: 'Or submit a Raydium AMM v4 pool address' }),
          el('input', { id: 'raydium-reference', type: 'text', class: 'mono', value: state.raydiumPool, placeholder: 'Paste a pool address', autoComplete: 'off', spellcheck: 'false', onInput: event => { state.raydiumPool = event.target.value.trim(); } }),
          el('button', { type: 'submit', class: 'btn', disabled: state.pending || state.raydiumPending, text: state.raydiumPending ? 'Checking pool account…' : 'Verify submitted pool' })),
        el('p', { class: 'small muted', text: 'A submitted pool is not attributed to the CoinGecko sample. RPC must independently match its program, layout and this exact mint.' }),
        raydium ? el('div', { role: 'status' }, el('strong', { text: raydium.status === 'pool_account_verified' ? 'Raydium AMM v4 pool account verified' : `Pool check: ${raydium.status.replaceAll('_', ' ')}` }),
          el('p', { class: 'small mono', text: `Checked pool ${raydium.poolAddress ?? state.raydiumPool}` }), el('p', { class: 'small', text: raydium.detail }), el('p', { class: 'small muted', text: raydium.scope }), receipt(raydium.source)) : null,
        state.raydiumError ? el('p', { class: 'field-error', role: 'alert', text: state.raydiumError }) : null);
    }
  }
  function render(target) {
    const sameMint = !!state.response?.report && target.querySelector('.snapshot')?.getAttribute('data-mint') === state.response.report.facts.address;
    const detailKey = node => node.id || [node.closest('[id]')?.id, node.querySelector(':scope > summary')?.textContent].join(':');
    const disclosures = sameMint ? new Map([...target.querySelectorAll('details')].map(node => [detailKey(node), node.open])) : new Map();
    const scrollPositions = sameMint ? ['.pool-list','.charts-column'].map(selector => [selector, target.querySelector(selector)?.scrollTop ?? 0]) : [];
    const focusKey = node => node.id || node.getAttribute('data-pool') || [node.tagName, node.getAttribute('aria-label') || node.getAttribute('name') || node.textContent?.trim(), node.getAttribute('type')].join('|');
    const active = sameMint && target.contains(document.activeElement) ? document.activeElement : null;
    const focusedKey = active ? focusKey(active) : null;
    const selection = active && ['INPUT','TEXTAREA'].includes(active.tagName) ? [active.selectionStart, active.selectionEnd] : null;
    chartDispose(); chartDispose = () => {};
    root = target;
    const indicator = document.querySelector('#terminal-indicator');
    if (indicator) {
      const fetching = state.pending || ['context','history','quotes','rugcheck','migration','verification','boosts','raydium'].some(kind => state[kind + 'Pending']);
      indicator.classList.toggle('is-fetching', fetching); indicator.classList.toggle('has-snapshot', !!state.response); indicator.classList.toggle('is-cached', !!state.response?.cache?.stale);
      indicator.textContent = fetching ? 'SOLANA MAINNET · FETCHING' : state.response?.cache?.stale ? 'SOLANA MAINNET · CACHED' : state.response ? 'SOLANA MAINNET · SNAPSHOT' : 'SOLANA MAINNET · ON DEMAND';
    }
    if (autoLoad && live && !started) { started = true; queueMicrotask(() => { if (!state.address && ui.isActive()) lookup('So11111111111111111111111111111111111111112'); }); }
    const input = el('input', { id: 'lookup-mint', name: 'mint', class: 'mono', autoComplete: 'off', spellcheck: 'false', value: state.address, placeholder: 'Paste a Solana token mint address', required: true, 'aria-describedby': 'lookup-error', onInput: e => { state.address = e.target.value; } });
    const form = el('form', { class: 'lookup-form', noValidate: '', onSubmit: event => { event.preventDefault(); lookup(input.value); } }, el('label', { for: 'lookup-mint', text: 'Token mint address' }), el('div', { class: 'lookup-input-row' }, el('div', { class: 'lookup-input' }, icon('lens', 20), input), el('button', { type: 'submit', class: 'btn primary', disabled: state.pending || !live }, state.pending ? icon('refresh', 18) : icon('lens', 18), state.pending ? 'Fetching evidence…' : 'Inspect token')),
      el('p', { class: 'field-error', id: 'lookup-error', role: 'alert', tabIndex: '-1', text: state.error ? `${state.error}${state.response ? ' The last successful snapshot is preserved below.' : ''}` : '' }));
    const main = el('section', { class: 'lookup-card card' }, form, el('div', { class: 'lookup-presets' }, el('span', { class: 'small muted', text: 'Quick lookup' }), ...[['USDC', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'], ['Wrapped SOL', 'So11111111111111111111111111111111111111112']].map(([name, mint]) => { const control = button(name, () => lookup(mint), 'preset'); control.disabled = state.pending || !live; return control; }),
      el('button', { type: 'button', class: 'btn preset', disabled: state.pending || !live, onClick: () => lookup(MIGRATION_EXAMPLE.mint, MIGRATION_EXAMPLE.signature), text: 'Migration example' }),
      el('span', { class: 'lookup-scope small muted' }, external('Powered by CoinGecko API', 'https://www.coingecko.com/en/api'))),
      el('details', { class: 'more-presets', id: 'more-example-tokens' }, el('summary', { text: 'More example tokens' }), el('div', { class: 'lookup-presets evidence-presets' },
        ...[['Migration case', MIGRATION_EXAMPLE.mint, MIGRATION_EXAMPLE.signature], ['Liquidity case', '3GP5xgK7cdSeWkgmcAh4vomARuDYoWi89saU3AKZnhKm', ''], ['Promotion case', '6icJeJwPdPdfRH9teSJDzsbMSzyRo9aHzP6TW3dihpos', '']].map(([name, mint, signature]) => el('button', { type: 'button', class: 'btn preset', disabled: state.pending || !live, title: 'Loads current evidence for a previously documented case. Historical observations do not establish the current outcome.', onClick: () => lookup(mint, signature), text: name })))));
    const report = state.response?.report;
    const content = !report ? el('div', { class: 'explorer-empty', 'aria-busy': String(state.pending) }, el('div', { class: 'empty-lens' }, icon('lens', 32)), el('h2', { text: state.pending || autoLoad && !state.error ? 'Loading verified pool evidence…' : 'Inspect a token' }), el('p', { text: state.pending ? 'Fetching CoinGecko receipts, followed by authority and promotion checks.' : 'Inspect liquidity, price agreement and data gaps for an exact mint.' }), el('div', { class: 'empty-capabilities' }, ...[['data', 'Pool liquidity'], ['shield', 'Authority checks'], ['file', 'Source evidence']].map(([glyph, text]) => el('span', {}, icon(glyph, 17), text))))
      : el('section', { class: state.pending ? 'snapshot is-loading' : 'snapshot', 'data-mint': report.facts.address, 'aria-busy': String(state.pending) },
        el('section', { class: 'terminal-hero' }, el('div', { class: 'hero-main' },
        el('div', { class: 'token-heading' }, el('div', { class: 'token-identity' }, tokenAvatar({ symbol: report.facts.symbol, imageUrl: report.facts.imageUrl }), el('div', {}, el('div', { class: 'token-name' }, el('h2', { id: 'token-title', tabIndex: '-1', text: report.facts.name }), pill(report.facts.symbol)), el('button', { class: 'address-copy', type: 'button', onClick: () => copyText(report.facts.address), 'aria-label': 'Copy inspected mint' }, el('code', { text: short(report.facts.address) }), icon('copy', 14)))),
          el('div', { class: 'snapshot-actions' }, el('span', { class: 'small muted', text: `${state.response.cache.hit ? 'Cached' : 'Retrieved'} ${date(report.completedAt)}` }),
            el('button', { type: 'button', class: 'btn', disabled: state.pending, title: 'Copies this mint and selected pool. Opening the link requests current evidence; it does not freeze these values.', onClick: () => copyText(explorerShareUrl(location.href, report.facts.address, state.chartPool || state.missingSharedPool)) }, icon('copy', 17), 'Copy live report link'), button('Export snapshot', download, '', 'file'))),
        state.response.cache.stale ? el('div', { class: 'notice', role: 'status' }, el('strong', { text: state.response.cache.archivedExample ? 'Archived example snapshot (upstream fallback)' : state.response.cache.reason === 'rate_limit' ? 'Cached snapshot (rate-limit fallback)' : 'Cached snapshot (upstream unavailable)' }), el('p', { text: `Captured ${state.response.cache.capturedAt}. These are earlier observed values, not a new live reading.` })) : null,
        el('div', { class: 'market-attribution' }, icon('data', 17), external('Powered by CoinGecko API', 'https://www.coingecko.com/en/api'), el('span', { class: 'small muted', text: `${report.sourceBackend === 'pro_rest' ? 'Authenticated onchain API' : 'GeckoTerminal onchain'} · inspectable source receipts` })),
        heroStatuses(report),
        el('div', { class: 'metrics-grid' }, metric('Token price', price(report.facts.priceUsd), 'E2', 'CoinGecko reported USD price'), metric('Market cap', compactMoney(report.facts.marketCapUsd), 'E2', 'FDV kept separate', money(report.facts.marketCapUsd)), metric('Sampled liquidity', compactMoney(report.facts.sampledLiquidityUsd), 'E3', `${report.facts.poolCount} returned pools${report.facts.pools.some(pool => poolLiquidityWarning(pool)) ? ' · includes flagged CLMM balances' : ''}`, money(report.facts.sampledLiquidityUsd)), metric('24h sampled volume', compactMoney(report.facts.sampledVolume24hUsd), 'E3', 'Returned pools only', money(report.facts.sampledVolume24hUsd)))), null),
        state.response.capabilities?.livePrice ? livePricePanel(report) : null,
        state.missingSharedPool ? el('div', { class: 'notice shared-pool-notice', role: 'status' }, el('strong', { text: 'Shared pool is outside the returned sample' }), el('p', { text: 'No other pool has been substituted in the chart. Choose a returned pool to continue.' }), el('code', { text: state.missingSharedPool })) : null,
        reportNavigation(), reportView(report),
        el('p', { class: 'snapshot-caption', text: 'Fresh cache: up to 5 minutes. During upstream failures, a previously verified snapshot may be retained for up to 1 hour with its exact timestamp. Preset fallbacks use genuine dated captures, labeled as archived.' }));
    root.replaceChildren(...[el('div', { class: 'page-heading' }, el('div', {}, el('h1', { text: 'Token explorer' }), el('p', { class: 'muted', text: 'Paste a mint. Explore its pools, token checks and source evidence.' }))), main,
      !live ? el('p', { class: 'panel-note', text: 'Live lookup is available on the published site and local workspace. This offline walkthrough contains saved investigations.' }) : null, content, ui.footer()].filter(Boolean));
    for (const node of root.querySelectorAll('details')) if (disclosures.has(detailKey(node))) node.open = disclosures.get(detailKey(node));
    updateLivePanel();
    for (const [selector, top] of scrollPositions) { const node = root.querySelector(selector); if (node) node.scrollTop = top; }
    if (focusedKey) {
      const replacement = [...root.querySelectorAll('input,textarea,select,button,summary,a,[tabindex]')].find(node => focusKey(node) === focusedKey && !node.disabled);
      if (replacement && replacement.getClientRects().length) { replacement.focus({ preventScroll: true }); if (selection && selection[0] !== null && replacement.setSelectionRange) replacement.setSelectionRange(...selection); }
    }
  }
  function heroStatuses(report) {
    const account = state.context?.result?.account, promo = state.context?.result?.promotions;
    const verified = !state.verificationPending && state.verification?.result?.instructionVerified === true;
    const orders = promo?.orders?.filter(row => row.status === 'approved').length;
    const authority = (label, value) => pill(label + ' · ' + (account?.status === 'available' ? value : state.contextPending ? 'checking' : 'unavailable'), account?.status === 'available' && value === 'revoked' ? 'green' : account?.status === 'available' && value === 'active' ? 'amber' : 'neutral');
    return el('div', { class: 'hero-statuses', 'aria-label': 'Reported token controls and evidence status' },
      authority('Mint authority', account?.mintAuthority), authority('Freeze authority', account?.freezeAuthority),
      pill('Migration · ' + migrationStatus({ verification: state.verification?.result, pending: state.verificationPending, observation: state.migration?.result, observing: state.migrationPending, error: state.migrationError }).label, verified ? 'green' : 'neutral'),
      pill(state.contextPending ? 'Promotion orders · checking' : promo?.status === 'available' || promo?.status === 'partial' ? `Approved promotion orders · ${orders ?? 0}${promo.status === 'partial' ? ' · partial' : ''}` : 'Promotion orders · unavailable'));
  }
  function coverageGauge(report) {
    const context = state.context?.result;
    const checks = [
      ...report.sources.map(row => ({ name: sourceLabel(row.id), available: row.status === 'available' })),
      { name: 'CoinGecko pool candles', available: state.history?.result?.status === 'available' },
      { name: 'RPC mint account', available: context?.account?.status === 'available' },
      { name: 'DEX Screener orders', available: context?.promotions?.status === 'available' },
      { name: 'RugCheck report', available: state.rugcheck?.result?.status === 'available' },
      ...[100,500,2500,10000].map(size => ({ name: 'Jupiter $' + size, available: state.quotes?.result?.rows?.some(row => row.usd === size && row.status === 'available') === true }))
    ];
    const available = checks.filter(row => row.available).length, expected = checks.length, circumference = 2 * Math.PI * 42;
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 100 100'); svg.setAttribute('aria-hidden','true');
    for (const progress of [false,true]) { const circle = document.createElementNS('http://www.w3.org/2000/svg','circle'); for (const [key,value] of Object.entries({ cx:'50',cy:'50',r:'42',class:progress?'coverage-progress':'coverage-track' })) circle.setAttribute(key,value); if(progress)circle.setAttribute('stroke-dasharray', (available / expected * circumference) + ' ' + circumference); svg.append(circle); }
    return el('aside', { class: 'coverage-gauge' }, el('h3', { text: 'Response coverage' }),
      el('div', { class: 'coverage-ring', role: 'img', 'aria-label': available + ' of ' + expected + ' automatic responses available; not a risk score' }, svg, el('div', { class: 'coverage-ring-value' }, String(available), el('small', { text: '/' + expected }))),
      el('p', { text: 'Available responses. Not a safety rating.' }),
      el('details', {}, el('summary', { text: 'Inspect coverage' }), el('ul', {}, ...checks.map(row => el('li', { text: row.name + ': ' + (row.available ? 'returned' : 'pending or unavailable') }))), el('p', { class: 'small muted', text: 'A returned report can still contain missing fields. Optional migration and boost checks are separate.' })));
  }
  function reportNavigation() {
    return el('nav', { class: 'report-navigation', 'aria-label': 'Report sections' },
      ...[['overview','Overview'], ['markets','Pools & charts'], ['checks','Checks'], ['sources','Sources']].map(([view, label]) =>
        el('button', { type: 'button', class: 'report-section-button', 'aria-pressed': String(state.view === view), 'data-report-view': view,
          onClick: () => { state.view = view; render(root); root.querySelector(`[data-report-view="${view}"]`)?.focus({ preventScroll: true }); }, text: label })));
  }
  function reportView(report) {
    const view = el('div', { class: 'report-view', id: 'report-view', tabIndex: '-1' });
    if (state.view === 'overview') {
      view.append(evidenceBrief(report),
        el('div', { class: 'overview-market-charts', 'aria-label': 'Price history and indicative quotes' }, marketPanelsView(report)),
        el('details', { class: 'card report-disclosure', id: 'market-detail-summary' }, el('summary', {}, el('strong', { text: 'More market details' }), el('span', { text: 'Pool age, largest reported balance and sharing' })),
          el('div', { class: 'report-disclosure-body' }, el('p', { text: `Largest reported pool: ${money(report.facts.deepestPoolUsd)}.` }),
            el('p', { class: 'small muted', text: report.facts.pools[0]?.createdAt ? `Largest reported pool first tracked ${date(report.facts.pools[0].createdAt)}. This is not token launch age.` : 'Pool tracking time was not returned.' }),
            el('p', { class: 'small muted', text: 'Report links fetch current evidence for this mint and pool. Export snapshot preserves this dated capture.' }))));
      return view;
    }
    if (state.view === 'markets') {
      view.append(el('div', { class: 'explorer-market-workspace' }, resultsPanel(report), el('aside', { class: 'charts-column', 'aria-label': 'Selected pool charts and token routes' }, marketPanelsView(report))));
      return view;
    }
    const original = dashboard(report), main = original.querySelector('.schema-main-grid'), lower = original.querySelector('.schema-bottom-grid');
    const [liquidity, migration] = [...main.children], [controls, promotion, sources] = [...lower.children];
    if (state.view === 'sources') {
      const providerSummary = sources.querySelector('.provider-coverage'); providerSummary?.remove();
      sources.querySelector(':scope > p')?.remove();
      view.append(el('section', { class: 'card source-status-summary' }, el('h2', { text: 'Source coverage' }), providerSummary), el('details', { id: 'raw-proof', class: 'card raw-proof-drawer' }, el('summary', { text: 'Raw Proof · requests, timestamps & fingerprints' }), sources),
        el('details', { class: 'card report-disclosure', id: 'source-coverage' }, el('summary', {}, el('strong', { text: 'Response coverage & optional providers' }), el('span', { text: 'Availability describes returned responses, not token safety' })),
          el('div', { class: 'report-disclosure-body' }, coverageGauge(report),
            el('p', { class: 'small muted', text: `PumpPortal: ${state.migrationPending ? 'observing new events' : state.migration ? state.migration.result?.status ?? 'report returned' : 'optional new-event listener not started'}. Helius: not configured; authority checks use keyless Solana RPC.` }))));
      return view;
    }
    const disclosure = (id, title, summary, content) => el('details', { id, class: 'card report-disclosure' },
      el('summary', {}, el('strong', { text: title }), el('span', { text: summary })), el('div', { class: 'report-disclosure-body' }, content));
    const account = state.context?.result?.account, promo = state.context?.result?.promotions;
    const migrationState = migrationStatus({ verification: state.verification?.result, pending: state.verificationPending, observation: state.migration?.result, observing: state.migrationPending, error: state.migrationError });
    const rugSummary = state.rugcheckPending ? 'Checking RugCheck…' : state.rugcheck?.result?.status === 'available' ? 'Provider report returned; individual fields may be missing' : 'Provider report unavailable';
    view.append(el('p', { class: 'view-intro muted', text: 'Choose a question. Each panel keeps its readings, explanations and limits together.' }),
      el('div', { class: 'report-check-grid' },
        disclosure('check-migration', 'Did liquidity migrate?', migrationState.label, migration),
        disclosure('check-controls', 'Can more tokens be minted or accounts frozen?', account?.status === 'available' ? `Mint authority: ${account.mintAuthority} · Freeze authority: ${account.freezeAuthority}` : 'Authority readings pending or unavailable', controls),
        disclosure('check-holders', 'Who holds the tokens, and is pool liquidity locked?', rugSummary, rugcheckView(report)),
        disclosure('check-promotions', 'Was paid promotion recorded?', ['available','partial'].includes(promo?.status) ? `${Array.isArray(promo.orders) ? promo.orders.filter(row => row.status === 'approved').length : 'Count not supplied;'} approved orders returned${promo.status === 'partial' ? ' · partial response' : ''}; payer not identified` : 'Promotion readings pending or unavailable', promotion),
        disclosure('check-market', 'Do the market readings agree?', 'Inspect rules-based CoinGecko checks', checksView(report)),
        disclosure('check-liquidity', 'How is liquidity distributed across pools?', 'Reported balances in the returned sample', liquidity)),
      el('details', { id: 'additional-checks', class: 'card advanced-checks' }, el('summary', { text: 'Advanced verification tools' }), forensicPanels()));
    return view;
  }
  function resultsPanel(report) {
    return el('section', { class: 'card results-panel', tabIndex: '-1', 'aria-label': 'Returned pools' },
      el('div', { class: 'results-header pool-list-heading' }, el('h2', { text: 'Choose a pool' }), el('span', { class: 'coverage-count', text: `${report.facts.poolCount} returned · first page` })), poolsView(report));
  }
  function marketPanelsView(report) {
    const history = state.history?.result?.poolAddress === state.chartPool ? state.history.result : null, quotes = state.quotes?.result, selected = report.facts.pools.find(p => p.address === state.chartPool);
    const selector = el('select', { 'aria-label': 'Price chart pool', disabled: state.historyPending, onChange: e => { const pool = report.facts.pools.find(pool => pool.address === e.target.value); if (pool) inspect(pool); } }, ...(!state.chartPool ? [el('option', { value: '', disabled: true, text: state.missingSharedPool ? 'Shared pool not in returned sample' : 'Choose a returned pool' })] : []), ...report.facts.pools.map(pool => el('option', { value: pool.address, text: `${pool.name} · ${pool.dex} · ${short(pool.address)}` })));
    selector.value = state.chartPool;
    const chart = el('div', { class: 'price-chart', role: 'img', 'aria-label': 'Hourly price candles and trading volume for the selected pool. Tabular values follow.' });
    if (history?.candles?.length) queueMicrotask(async () => { try { const dispose = await mountPriceChart(chart, history.candles, state.verification?.result?.instructions?.some(i => i.poolAddress === history.poolAddress) ? state.verification.result : null); if (chart.isConnected) chartDispose = dispose; else dispose(); } catch { if (chart.isConnected) chart.textContent = 'Chart renderer unavailable. Verified candles remain in the table below.'; } });
    const rows = quotes?.rows ?? [], impacts = rows.filter(r => Number.isFinite(r.impactPct)).map(r => Math.abs(r.impactPct)), maxImpact = Math.max(0.01, ...impacts);
    const impactRows = rows.map(row => { const drift = row.status === 'available' && Number.isFinite(row.inputValueUsd) && Number.isFinite(row.outputUnits) && quotes.spotPriceUsd > 0 ? row.inputValueUsd - row.outputUnits * quotes.spotPriceUsd : null; return el('div', { class: 'quote-row' }, el('strong', { text: `$${row.usd.toLocaleString()}` }),
      el('div', { class: 'impact-track' }, Number.isFinite(row.impactPct) ? (() => { const bar = el('span', { class: 'impact-bar' + (Math.abs(row.impactPct) > 5 ? ' impact-large' : Math.abs(row.impactPct) >= 1 ? ' impact-moderate' : '') }); bar.style.width = `${Math.abs(row.impactPct) / maxImpact * 49}%`; bar.style[row.impactPct < 0 ? 'right' : 'left'] = '50%'; return bar; })() : null),
      el('span', { class: 'mono', text: row.status === 'no_route' ? 'No route returned' : row.status !== 'available' ? `Unavailable${row.httpStatus ? ' · HTTP ' + row.httpStatus : ''}` : row.impactPct === null ? 'Impact unreported' : `${row.impactPct.toFixed(4)}%` }), el('span', { class: 'quote-drift', title: drift === null ? 'No matched spot comparison available' : 'Quoted input USD minus output tokens valued at captured CoinGecko spot: ' + String(drift) + ' USD. Network fees excluded.', text: drift === null ? 'USD difference · unavailable' : 'Cost − spot value ' + (drift > 0 ? '+' : '') + money(drift) })); });
    return el('div', { class: 'market-panels' },
      el('section', { class: 'card chart-card', 'aria-busy': String(state.historyPending) }, el('div', { class: 'chart-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: sourceLabel('C1') }), el('h2', { text: 'Price & trading volume' })), pill('Hourly candles')),
        selector, selected && poolLiquidityWarning(selected) ? el('p', { class: 'pool-warning small', text: poolLiquidityWarning(selected).label + ' · Reported reserves do not establish executable depth.' }) : null, selected ? el('div', { class: 'active-pool-heading' }, el('strong', { text: selected.name }), pill('Selected pool')) : null, state.pool?.observation?.poolAddress === state.chartPool ? el('p', { class: 'small muted', text: `Checked pool liquidity ${money(state.pool.observation.facts.liquidityUsd)} · 24h volume ${money(state.pool.observation.facts.volume24hUsd)} · Captured ${state.pool.observation.capturedAt}` }) : null, state.poolError ? el('p', { role: 'status', class: 'small muted', text: state.poolError }) : null, selected ? el('p', { class: 'small muted', text: `${short(selected.address)} · Pool created ${selected.createdAt ?? 'at an unknown time'}` }) : null,
        state.historyPending ? el('div', { class: 'chart-placeholder', role: 'status', text: 'Loading observed candles…' }) : history?.candles?.length ? chart : el('div', { class: 'chart-placeholder', text: state.missingSharedPool ? 'The shared pool is not in the current returned sample. Select a pool to inspect its own candles.' : state.historyError || 'No candle observations returned for this pool.' }),
        history ? el('p', { class: 'small muted', text: `${state.history.stale ? 'Cached Snapshot · ' : ''}${history.source.capturedAt} · ${history.candles.length} observed intervals. Latest candle ${history.candles.length ? new Date(history.candles.at(-1).time * 1000).toISOString() : 'not returned'}. Gaps are not filled. Volume is not liquidity.` }) : null,
        history?.candles?.length ? el('details', {}, el('summary', { text: 'Inspect latest 20 candle observations' }), el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ...['UTC time','Open','High','Low','Close','Volume USD'].map(text => el('th', { text })))), el('tbody', {}, ...history.candles.slice(-20).map(c => el('tr', {}, ...[new Date(c.time*1000).toISOString(), c.open, c.high, c.low, c.close, c.volume].map(value => el('td', { text: String(value) })))))))) : null,
        el('p', { class: 'small muted' }, el('a', { href: 'https://www.tradingview.com/', target: '_blank', rel: 'noopener noreferrer', text: 'TradingView Lightweight Charts™' }), ' · Copyright (с) 2025 TradingView, Inc.')),
      el('section', { class: 'card chart-card', 'aria-busy': String(state.quotesPending) }, el('div', { class: 'chart-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: sourceLabel('J1') }), el('h2', { text: 'Indicative route impact' })), pill('Quote only')),
        el('p', { class: 'small muted', text: 'Four USD-equivalent buy sizes. Signed impact is reported by Jupiter; it is not a safety rating. Quotes may span several pools.' }),
        state.quotesPending && !rows.length ? el('div', { class: 'chart-placeholder', role: 'status', text: 'Reading four routes at the provider’s allowed pace…' }) : rows.length ? el('div', { class: 'impact-ladder' }, ...impactRows) : el('div', { class: 'chart-placeholder', text: state.quotesError || 'Quotes have not been collected.' }),
        state.quotesPending && rows.length ? el('p', { role: 'status', class: 'small muted', text: `${rows.length}/4 routes checked…` }) : state.quotesError && rows.length ? el('p', { class: 'small field-error', text: state.quotesError }) : null,
        el('div', { class: 'quote-legend', 'aria-label': 'Absolute impact magnitude, not safety' }, el('span', { text: 'Below 1%' }), el('span', { text: '1–5%' }), el('span', { text: 'Above 5%' })),
        el('button', { class: 'btn', type: 'button', disabled: state.quotesPending, onClick: () => extraCheck('quotes', '/api/quotes'), text: 'Refresh quotes' }),
        quotes ? el('details', {}, el('summary', { text: 'Execution prices, reference times & fees' }), el('p', { class: 'small muted', text: `Input USD reference ${quotes.inputPriceCapturedAt}; CoinGecko output spot ${quotes.spotCapturedAt}. Differences can include fees and timing. Network fees are excluded.` }), ...rows.map(row => el('p', { class: 'small', text: row.status === 'available' ? `$${row.usd}: ${price(row.executionPriceUsd)} / token; ${row.differenceVsSpotPct === null ? 'spot difference unknown' : row.differenceVsSpotPct.toFixed(4) + '% vs spot'}; provider fee ${row.feeBps ?? 'unknown'} bps; ${row.router}; provider USD values in ${row.providerInputValueUsd ?? 'unknown'}, out ${row.providerOutputValueUsd ?? 'unknown'}; ${row.capturedAt}; SHA-256 ${row.sha256 ?? 'unavailable'}` : `$${row.usd}: ${row.status}; ${row.capturedAt}` }))) : null,
        el('p', { class: 'small muted', text: quotes ? `Captured ${quotes.source.capturedAt}. Input prices convert notional USD; USDC is not assumed to equal $1. No swap is signed or sent.` : 'Missing routes and provider failures remain distinct; neither establishes fraud.' })));
  }
  function rugcheckView(report) {
    const result = state.rugcheck?.result, available = result?.status === 'available';
    const selectedPool = state.chartPool || report.facts.pools[0]?.address, pool = result?.markets?.find(row => row.poolAddress === selectedPool);
    const field = (label, value) => el('div', { class: 'schema-field' }, el('span', { class: 'small muted', text: label }), el('strong', { text: value }));
    const percent = value => Number.isFinite(value) ? `${value.toFixed(2)}%` : 'Not reported';
    return el('section', { class: 'card rugcheck-panel' }, el('div', { class: 'chart-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: sourceLabel('G1') }), el('h2', { text: 'LP, holders & provider flags' })), pill(state.rugcheckPending ? 'Checking' : available ? 'Provider report' : result?.source?.httpStatus === 429 ? 'Rate limited' : ['identity_mismatch','invalid_report','invalid_json'].includes(result?.failure) ? 'Report rejected' : 'Unavailable')),
      state.rugcheck?.stale ? el('p', { class: 'panel-note', text: `Cached Snapshot · ${result.source.capturedAt} · ${state.rugcheck.reason === 'rate_limit' ? 'rate-limit fallback' : 'upstream unavailable'}` }) : null,
      state.rugcheck?.upstreamAttempt ? el('p', { class: 'small muted', text: `Latest upstream attempt: ${state.rugcheck.upstreamAttempt.httpStatus ? 'HTTP ' + state.rugcheck.upstreamAttempt.httpStatus : state.rugcheck.upstreamAttempt.failure || 'transport unavailable'} at ${state.rugcheck.upstreamAttempt.capturedAt}. The displayed report retains its original capture time.` }) : null,
      state.rugcheck?.retryAt ? el('p', { class: 'small muted', text: `Upstream retry allowed after ${state.rugcheck.retryAt}. Refreshes before then reuse the cached response.` }) : null,
      !available ? el('p', { class: 'small muted', text: state.rugcheckError || result?.detail || 'Retrieving a read-only token report. Missing data will remain explicit.' }) :
      el('div', { class: 'rugcheck-grid' },
        el('div', {}, el('h3', { text: 'Selected pool LP' }), el('code', { class: 'small', text: selectedPool ? short(selectedPool) : 'No returned pool' }),
          field('LP locked · RugCheck reported', percent(pool?.lockedPct)),
          Number.isFinite(pool?.lockedPct) ? el('meter', { class: 'holder-meter', min: '0', max: '100', value: String(pool.lockedPct), 'aria-label': 'RugCheck reported LP locked percentage for the selected pool' }) : null,
          field('Separate burn percentage', 'Not supplied by RugCheck'),
          el('p', { class: 'small muted', text: pool ? 'This is the provider’s LP locked field. Do not interpret it as an independently proven lock, burn or withdrawal guarantee.' : 'RugCheck did not return a matching LP reading for this selected CoinGecko pool.' }),
          field('Locker scan status', result.lockerScanStatus ?? 'Not reported'),
          el('details', {}, el('summary', { text: `${result.markets.length} matching token markets returned` }), ...result.markets.map(row => el('p', { class: 'small', text: `${short(row.poolAddress)} · ${row.venue || 'venue unreported'} · LP locked ${percent(row.lockedPct)}` })))),
        el('div', {}, el('h3', { text: 'Token-account concentration' }), field('Largest ten returned accounts', percent(result.top10AccountSharePct)),
          Number.isFinite(result.top10AccountSharePct) ? el('meter', { class: 'holder-meter', min: '0', max: '100', value: String(result.top10AccountSharePct), 'aria-label': 'RugCheck top ten token-account share' }) : null,
          field('Reported holder count', result.reportedHolderCount === null ? 'Not reported' : String(result.reportedHolderCount)),
          el('p', { class: 'small muted', text: 'Accounts may include pool vaults and custodians. This is not wallet concentration, circulating float or LP ownership.' }),
          el('details', {}, el('summary', { text: 'Inspect returned token accounts' }), ...result.holderAccounts.map(row => el('p', { class: 'small', text: `${short(row.address)} · ${percent(row.pct)}${row.owner ? ' · owner ' + short(row.owner) : ''}${row.owner === selectedPool ? ' · selected pool vault owner' : ''}${row.insider === true ? ' · provider insider flag' : ''}` })))),
        el('div', {}, el('h3', { text: 'Creator & insider context' }), field('Reported creator', result.creator ? short(result.creator) : 'Not reported'),
          field('Creator balance · provider raw units', result.creatorBalanceRaw ?? 'Not reported'),
          field('Graph insider detections · provider', result.graphInsidersDetected === null ? 'Not reported' : String(result.graphInsidersDetected)),
          el('p', { class: 'small muted', text: `${result.insiderFlaggedAccounts} flagged accounts among ${result.insiderFlagsReturned} returned insider readings. Missing network data is not a clean result. Creator holding percentage is not established.` }),
          el('details', { open: result.risks.length ? '' : undefined }, el('summary', { text: result.riskCoverage === 'returned' ? `${result.risks.length} provider risk flags returned · ${result.creatorInsiderFlags.length} mention creator/insiders` : 'Risk-flag coverage unavailable' }),
            ...result.risks.map(risk => el('div', { class: 'provider-risk' }, pill(risk.level, risk.level === 'danger' ? 'red' : risk.level === 'warn' ? 'amber' : 'neutral'), el('strong', { text: risk.name }), el('p', { class: 'small', text: risk.description }), risk.value ? el('span', { class: 'small muted', text: risk.value }) : null))))),
      result?.source ? el('p', { class: 'small muted', text: `Retrieved ${result.source.capturedAt}${available ? '; provider report update time not supplied' : ''}. ${available && result.tokenDetectedAt ? 'Token detection date: ' + result.tokenDetectedAt + ' (not a scan timestamp).' : ''}` }) : null,
      available ? el('p', { class: 'small muted', text: result.scope }) : null,
      result?.warnings?.length ? el('p', { class: 'small muted', text: result.warnings.join(' ') }) : null,
      el('button', { type: 'button', class: 'btn', disabled: state.rugcheckPending || state.pending, onClick: () => extraCheck('rugcheck', '/api/rugcheck'), text: 'Refresh RugCheck' }));
  }
  function dashboard(report) {
    const f = report.facts, context = state.context?.result, account = context?.account, promo = context?.promotions, verification = state.verification?.result;
    const verified = !state.verificationPending && verification?.instructionVerified === true;
    const approved = promo?.orders?.filter(order => order.status === 'approved').length;
    const openChecks = () => { state.view = 'checks'; render(root); const node = root.querySelector('#additional-checks'); node.open = true; const input = node.querySelector('#migration-signature'); input.closest('details').open = true; input.focus(); input.scrollIntoView({ block: 'center' }); };
    const migrationView = migrationStatus({ verification, pending: state.verificationPending, observation: state.migration?.result, observing: state.migrationPending, error: state.migrationError });
    const field = (label, value, note) => el('div', { class: 'schema-field' }, el('span', { class: 'small muted', text: label }), el('strong', { text: value }), note ? el('span', { class: 'small muted', text: note }) : null);
    const heading = (title, note) => el('div', { class: 'schema-card-heading' }, el('h2', { text: title }), note ? el('span', { class: 'small muted', text: note }) : null);
    const pools = selectPools(f.pools).filter(pool => Number.isFinite(pool.liquidityUsd) && pool.liquidityUsd >= 0).slice(0, 6);
    const maximum = Math.max(0, ...pools.map(pool => pool.liquidityUsd));
    const migration = state.migration?.result;
    const sources = [...[state.history?.result?.source, state.quotes?.result?.source].filter(Boolean).map(source => ({ ...source, name: source.provider === 'Jupiter' ? 'Indicative swap routes' : 'Pool price and volume candles' })), ...report.sources.map(source => ({ ...source, capturedAt: source.observedAt })), state.rugcheck?.result?.source, account?.source, promo?.source, migration?.source, verification?.source, state.boosts?.result?.source, state.raydium?.result?.source].filter(Boolean);
    return el('div', { class: 'schema-dashboard' },
      el('section', { class: 'card evidence-overview' },
        el('div', {}, el('p', { class: 'eyebrow', text: 'Evidence coverage' }), el('h2', { text: `${report.coverage.available} of 3 market responses available` }), el('p', { class: 'small muted', text: 'Coverage describes the returned data. It is not a safety or risk score.' })),
        el('div', { class: 'coverage-signals' }, ...report.sources.map(source => el('div', {}, pill(source.status === 'available' ? 'Available' : 'Unavailable', source.status === 'available' ? 'green' : 'neutral'), sourceRef(source.id))),
          el('div', {}, pill(state.contextPending ? 'RPC checking' : account?.status === 'available' ? 'Mint account confirmed' : 'Mint account unknown', account?.status === 'available' ? 'green' : 'neutral')))),
      el('div', { class: 'schema-main-grid' },
        el('section', { class: 'card schema-card' }, heading('Liquidity across pools', sourceLabel('E3')),
          el('p', { class: 'small muted', text: 'Largest reported balances in the returned sample. Bars share a scale; these are not executable trade quotes.' }),
          pools.length ? el('div', { class: 'liquidity-bars' }, ...pools.map(pool => el('div', { class: 'liquidity-bar-row' },
            el('div', { class: 'liquidity-bar-label' }, el('span', { text: humanDex(pool.dex), title: pool.address }), el('strong', { text: money(pool.liquidityUsd) })),
            el('meter', { min: '0', max: String(maximum || 1), value: String(pool.liquidityUsd), 'aria-label': `${humanDex(pool.dex)} pool ${pool.address}: ${money(pool.liquidityUsd)} reported liquidity` }),
            el('code', { class: 'small muted', text: short(pool.address) })))) : el('p', { class: 'empty-chart', text: 'Pool liquidity was not returned. No chart values are substituted.' }),
          el('p', { class: 'small muted', text: `${f.poolCount} pools returned · first page only` }), sourceRef('E3')),
        el('section', { class: 'card schema-card migration-trail' + (verified ? ' is-verified' : ''), tabIndex: '-1', 'aria-label': 'Migration evidence' }, heading('Migration trail', verified ? verification.verificationBasis === 'cached_finalized_rpc_receipt' ? 'Cached finalized receipt' : 'RPC decoded' : state.verificationPending ? 'Checking' : verification ? 'Check complete' : 'Optional check'),
          pill(migrationView.label, verified ? 'green' : 'neutral'), el('p', { class: 'small migration-note', role: 'status', text: migrationView.note }),
          el('ol', { class: 'trail-steps' },
            el('li', {}, field('Origin', verified ? 'Pump.fun bonding curve' : 'Not established', verified ? 'Matching migrate instruction' : null)),
            el('li', {}, field('Transaction', verified ? 'Confirmed and decoded' : verification?.status === 'not_found' ? 'RPC history unavailable' : state.verificationPending ? 'Checking submitted transaction' : verification ? 'No matching migration confirmed' : 'Awaiting transaction check', verified ? verification.blockTime ?? 'Chain time not returned' : verification ? null : migration?.records?.length ? 'Provider report needs RPC corroboration' : null)),
            el('li', {}, field('Destination', verified ? 'PumpSwap' : 'Not established'), verified ? el('code', { class: 'trail-address', text: verification.instructions[0].poolAddress }) : null)),
          el('div', { class: 'evidence-links' }, verified ? external('Open verified transaction', verification.source.url) : null,
            verification?.receiptUrl === 'https://github.com/javohiryusujanov-max/mintlens/blob/main/evidence/capabilities/migration-finalized-rpc-receipt.json' ? el('a', { href: verification.receiptUrl, target: '_blank', rel: 'noopener noreferrer', text: 'Inspect captured RPC receipt' }) : null),
          verification?.liveCheck ? el('p', { class: 'small muted', text: `Live RPC attempt ${verification.liveCheck.checkedAt}: ${verification.liveCheck.status.replaceAll('_', ' ')}. The cached receipt retains its original timestamp.` }) : null,
          verification?.historicalReceiptConflict ? el('p', { class: 'field-error', role: 'status', text: 'The live RPC response conflicts with the historical receipt. No verified verdict is shown.' }) : null,
          el('div', { class: 'migration-actions' }, state.migrationSignature ? el('button', { type: 'button', class: 'btn primary', disabled: state.pending || state.verificationPending, onClick: () => extraCheck('verification', '/api/migration-reference-live', state.migrationSignature), text: state.verificationPending ? 'Checking transaction…' : verified ? 'Recheck live RPC' : 'Verify transaction' }) : null, button(state.migrationSignature ? 'Other migration checks' : 'Check a transaction', openChecks)), el('details', { class: 'migration-limits' }, el('summary', { text: 'What this verifies' }), el('p', { class: 'small muted', text: 'The transaction must succeed and decode a matching Pump.fun → PumpSwap migration. The preset can use its explicitly dated, finalized RPC receipt, decoded again server-side. Live rechecks are separate and can be unavailable; contradictory responses do not become green. Raydium pool presence alone does not prove migration. A verified migration does not establish token safety or explain later liquidity changes.' })))),
      el('div', { class: 'schema-bottom-grid' },
        el('section', { class: 'card schema-card' }, heading('Token controls', 'Reported state'),
          field('Mint authority', account?.status === 'available' ? account.mintAuthority : f.mintAuthority, account?.status === 'available' ? sourceLabel('R1') : sourceLabel('E1')),
          field('Freeze authority', account?.status === 'available' ? account.freezeAuthority : f.freezeAuthority),
          Number.isFinite(f.top10HolderPct) && f.holderFresh ? el('meter', { class: 'holder-meter', min: '0', max: '100', value: String(f.top10HolderPct), 'aria-label': 'Provider-reported top ten holder share' }) : null,
          field('Top ten holder share', Number.isFinite(f.top10HolderPct) && f.holderFresh ? `${f.top10HolderPct}%` : 'Unknown', 'Holder share is not LP ownership'),
          el('p', { class: 'small muted', text: 'LP and creator findings are reported separately in the RugCheck panel. Provider readings do not establish token safety.' })),
        el('section', { class: 'card schema-card' }, heading('Promotion context', 'DEX Screener'),
          pill(state.contextPending ? 'Checking provider' : promo?.status === 'partial' ? 'Partial order response' : promo?.status === 'available' ? 'Order records returned' : 'Coverage unknown'),
          field('Approved orders returned', Number.isInteger(approved) ? String(approved) : 'Unknown'),
          field('Current boost units', Number.isInteger(state.boosts?.result?.activeBoostUnits) ? String(state.boosts.result.activeBoostUnits) : 'Not checked or unavailable'),
          el('button', { type: 'button', class: 'btn', disabled: state.pending || state.boostsPending, onClick: () => extraCheck('boosts', '/api/boosts'), text: state.boostsPending ? 'Checking boosts…' : 'Read current boosts' }),
          el('details', { class: 'promotion-explanation' }, el('summary', { text: 'What do promotion orders mean?' }), el('p', { class: 'small muted', text: 'DEX Screener records paid promotion orders for this token. It does not identify who paid. These records alone do not establish developer payment, organic demand or fraud. Current boosts are a separate snapshot; complete promotion history is unavailable.' }))),
        el('section', { class: 'card schema-card' }, heading('Source receipts', 'Inspectable captures'), el('p', { class: 'small muted', text: verified
          ? 'This mint has a matching verified historical migration transaction. See the migration trail for its evidence and capture time. PumpPortal is a separate optional listener for new reports.'
          : 'A migration is established only when the migration trail shows a matching verified transaction. PumpPortal can observe new reports; an unstarted listener supplies no migration evidence.' }),
          el('ul', { class: 'provider-coverage small' }, ...[['CoinGecko', `${report.coverage.available}/3 market responses`], ['Solana RPC', account?.status ?? 'pending or unavailable'], ['Jupiter', state.quotesPending ? 'reading routes' : state.quotes?.result ? `${state.quotes.result.rows.filter(r => r.status === 'available').length}/4 quotes returned` : 'unavailable'], ['DEX Screener', promo?.status ?? 'pending or unavailable'], ['PumpPortal', state.migrationPending ? 'listening for new events' : migration?.status ?? 'new-event listener not started'], ['Helius', 'not configured; keyless RPC checks'], ['RugCheck', state.rugcheckPending ? 'checking' : state.rugcheck?.result?.status ?? 'not checked']].map(([name, status]) => el('li', {}, el('strong', { text: name }), ' · ', status))),
          el('div', { class: 'receipt-index' }, ...sources.map(source => el('details', { 'data-source': source.id }, el('summary', {}, el('strong', { text: sourceLabel(source.id).split(' · ')[0] }), el('span', { text: sourceLabel(source.id).split(' · ')[1] }), Number.isInteger(source.httpStatus) ? el('span', { class: 'http-status' + (source.httpStatus >= 400 ? ' unavailable' : ''), text: 'HTTP ' + source.httpStatus }) : null),
            el('p', { class: 'small muted', text: source.capturedAt, title: date(source.capturedAt) }), el('code', { text: source.endpoint }), source.sha256 ? el('button', { type: 'button', class: 'fingerprint-btn mono', onClick: () => copyText(source.sha256), title: 'Copy ' + sourceLabel(source.id) + ' SHA-256 fingerprint', text: 'SHA-256 ' + source.sha256 }) : el('p', { class: 'small mono', text: 'No aggregate fingerprint supplied; inspect individual quote receipts where available.' }), external('Open source', source.url)))),
          el('p', { class: 'small muted', text: 'Fingerprints bind captured content; they do not prove provider accuracy.' }))),
      el('div', { class: 'schema-data-limits' }, icon('data', 17), el('span', { text: 'Historical candles describe the selected pool. Jupiter quotes describe aggregated routes. Neither proves token safety.' })));
  }
  return { render, open, stopLive };
}
