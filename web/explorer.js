// All figures come from a returned snapshot. This view never invents AI output.
export function selectPools(pools, query = '', sort = 'liquidity') {
  const selected = pools.filter(p => `${p.name} ${p.dex} ${p.address}`.toLowerCase().includes(query.toLowerCase()));
  if (sort === 'name') return selected.sort((a, b) => a.name.localeCompare(b.name));
  const field = sort === 'volume' ? 'volume24hUsd' : 'liquidityUsd';
  return selected.sort((a, b) => (b[field] ?? -1) - (a[field] ?? -1));
}

export function createExplorer(ui, { live, browserData = false, fetcher = fetch } = {}) {
  const { el, icon, button, pill, short, currency, date, external, copyText, toast } = ui;
  const state = { address: '', response: null, pending: false, error: '', tab: 'pools', query: '', sort: 'liquidity', pool: null, poolPending: false,
    context: null, contextPending: false, contextError: '', migration: null, migrationPending: false, migrationError: '', verification: null, verificationPending: false };
  let root, generation = 0, browserApi;
  const money = value => currency(value);
  const compactMoney = value => typeof value === 'number' && Math.abs(value) >= 1_000_000 ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(value) : money(value);
  const price = value => value === null || value === undefined ? 'Unknown' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 8, minimumFractionDigits: 2 }).format(value);
  const post = async (path, body) => {
    let response;
    if (browserData) {
      // The public keyless API supports browser requests. No credentials or local
      // agent state enter this transport, and the same bounded checks are reused.
      if (!browserApi) { const { createPublicResearchApi } = await import('./public-api.mjs'); browserApi = createPublicResearchApi({ clientOrigin: location.origin }); }
      response = await browserApi(new Request(location.origin + path, { method: 'POST', headers: { Origin: location.origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    } else response = await fetcher(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json(); if (!response.ok) throw new Error(data.error || 'This lookup is unavailable.'); return data;
  };
  async function lookup(address) {
    if (state.pending || !live) return;
    state.address = address.trim(); state.error = ''; state.pending = true; state.pool = null;
    // A previous mint must never appear to be a result for a new or failed mint.
    if (state.response?.report.facts.address !== state.address) state.response = null;
    state.context = null; state.contextError = ''; state.contextPending = false; state.migration = null; state.migrationError = ''; state.migrationPending = false; state.verification = null; state.verificationPending = false;
    render(root);
    const request = ++generation;
    try { const data = await post('/api/research', { address: state.address }); if (request !== generation) return; state.response = data; state.query = ''; state.tab = 'pools'; }
    catch (error) { state.error = error.message; }
    finally { state.pending = false; if (ui.isActive()) { render(root); if (state.error) root.querySelector('#lookup-error')?.focus(); else root.querySelector('#token-title')?.focus({ preventScroll: true }); } }
    if (!state.error && request === generation) await extraCheck('context', '/api/context');
  }
  async function extraCheck(kind, path, signature) {
    if (state[`${kind}Pending`] || !state.response || state.pending) return;
    const report = state.response.report, request = generation;
    state[`${kind}Pending`] = true; state[kind === 'context' ? 'contextError' : 'migrationError'] = '';
    if (ui.isActive()) render(root);
    try {
      const result = await post(path, { address: report.facts.address, reportId: report.id, ...(signature ? { signature } : {}) });
      if (request === generation) state[kind] = result;
    } catch (error) { if (request === generation) state[kind === 'context' ? 'contextError' : 'migrationError'] = error.message; }
    finally { if (request === generation) { state[`${kind}Pending`] = false; if (ui.isActive()) render(root); } }
  }
  function sourceRef(id) { return button(id, () => { state.tab = 'sources'; render(root); root.querySelector(`#explorer-source-${id}`)?.focus(); }, 'source-ref'); }
  function metric(label, value, ref, note, exact = value) { return el('div', { class: 'metric' }, el('div', { class: 'metric-label' }, el('span', { text: label }), sourceRef(ref)), el('strong', { text: value, title: exact }), exact !== value ? el('span', { class: 'sr-only', text: `Exact reported value ${exact}.` }) : null, el('span', { class: 'small muted', text: note })); }
  function download() {
    const report = state.response.report;
    const captured = { ...report, supplementaryEvidence: { context: state.context, migration: state.migration, verification: state.verification }, integrityScope: 'The report integrity field covers the original CoinGecko snapshot; supplementary sources carry their own response fingerprints.' };
    const url = URL.createObjectURL(new Blob([JSON.stringify(captured, null, 2)], { type: 'application/json' }));
    const link = el('a', { href: url, download: `mintlens-${report.facts.address}-${report.completedAt.slice(0, 10)}.json` }); link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Snapshot downloaded.');
  }
  async function inspect(pool) {
    if (state.poolPending) return;
    state.poolPending = true; const control = root.querySelector(`[data-pool="${pool.address}"]`); if (control) { control.disabled = true; control.textContent = 'Checking…'; }
    const report = state.response.report;
    try {
      const result = await post('/api/pool', { address: report.facts.address, poolAddress: pool.address, reportId: report.id });
      if (ui.isActive() && state.response.report.id === report.id) showPool(result);
    } catch (error) { toast(error.message); }
    finally { state.poolPending = false; if (control) { control.disabled = false; control.textContent = 'Check pool'; } }
  }
  function showPool(result) {
    const p = result.observation, f = p.facts;
    const dialog = el('dialog', { class: 'pool-dialog', 'aria-labelledby': 'pool-dialog-title' },
      el('div', { class: 'dialog-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: 'Individual pool check' }), el('h2', { id: 'pool-dialog-title', text: f.name })), button('Close', () => dialog.close(), '', 'close')),
      el('div', { class: 'coverage' }, pill('Mint relationship verified', 'green'), pill(result.cached ? 'Cached observation' : 'New observation')),
      el('p', { class: 'mono address-text', text: p.poolAddress }),
      el('dl', { class: 'pool-metrics' }, ...[['Reported liquidity', money(f.liquidityUsd)], ['24h volume', money(f.volume24hUsd)], ['Token price', price(f.tokenPriceUsd)], ['Venue', f.dex]].map(([label, value]) => el('div', {}, el('dt', { text: label }), el('dd', { text: value })))),
      el('p', { class: 'small muted', text: `Retrieved ${date(p.capturedAt)} · ${result.providerReads} new provider reads` }),
      el('p', { class: 'small muted', text: p.limitation }), external('Open pool on GeckoTerminal', p.source.url));
    document.body.append(dialog); dialog.addEventListener('close', () => dialog.remove()); dialog.showModal();
  }
  function poolsView(report) {
    const body = el('div', { id: 'pool-rows' });
    const search = el('input', { type: 'search', value: state.query, placeholder: 'Filter pools or venues', 'aria-label': 'Filter returned pools', onInput: e => { state.query = e.target.value; rows(); } });
    const sort = el('select', { 'aria-label': 'Sort returned pools', onChange: e => { state.sort = e.target.value; rows(); } }, ...[['liquidity', 'Liquidity: high to low'], ['volume', 'Volume: high to low'], ['name', 'Pool name']].map(([value, text]) => el('option', { value, text })));
    sort.value = state.sort;
    function rows() {
      const pools = selectPools(report.facts.pools, state.query, state.sort);
      body.replaceChildren(pools.length ? el('div', { class: 'table-wrap', tabIndex: '0', 'aria-label': 'Returned pool observations' }, el('table', { class: 'pools-table' },
        el('thead', {}, el('tr', {}, ...['Pool / venue', 'Reported liquidity', '24h volume', 'Token price', ''].map(text => el('th', { scope: 'col', text })))),
        el('tbody', {}, ...pools.map(pool => el('tr', {}, el('td', {}, el('strong', { text: pool.name }), el('span', { class: 'pool-sub', text: humanDex(pool.dex) }), el('span', { class: 'mono muted small', title: pool.address, text: short(pool.address) })),
          el('td', { class: 'value', text: money(pool.liquidityUsd) }), el('td', { class: 'value', text: money(pool.volume24hUsd) }), el('td', { class: 'value', text: price(pool.priceUsd) }), el('td', {}, el('button', { type: 'button', class: 'btn small', 'data-pool': pool.address, onClick: () => inspect(pool), text: 'Check pool' })))))))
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
    return el('div', { class: 'source-list' }, ...report.sources.map(source => el('article', { class: 'source-card', id: `explorer-source-${source.id}`, tabIndex: '-1' }, el('div', { class: 'row' }, el('h3', { text: `${source.id} · ${source.name}` }), pill(source.status, source.status === 'available' ? 'green' : 'amber')),
      el('p', { class: 'small muted', text: `Retrieved ${date(source.observedAt)}` }), el('code', { text: source.endpoint }),
      el('details', {}, el('summary', { text: 'Response fingerprint' }), el('code', { text: source.sha256 ?? 'Unavailable' })), external('Open token on GeckoTerminal', source.url))), el('p', { class: 'panel-note', text: 'Retrieval time is not a provider freshness guarantee. Missing fields remain unknown.' }));
  }
  function receipt(source) {
    if (!source) return null;
    return el('details', { class: 'forensic-receipt' }, el('summary', { text: `${source.id} · Live source receipt` }),
      el('p', { class: 'small muted', text: `Retrieved ${date(source.capturedAt)}` }), el('code', { text: source.endpoint }),
      el('p', { class: 'small', text: source.sha256 ? `SHA-256 ${source.sha256}` : 'No validated response fingerprint available.' }), external('Open source reference', source.url));
  }
  function forensicPanels() {
    const context = state.context?.result, account = context?.account, promotion = context?.promotions;
    const orderCount = promotion?.orders?.length, paidCount = promotion?.orders?.filter(order => order.status === 'approved').length ?? 0;
    const migration = state.migration?.result, verification = state.verification?.result;
    const verified = verification?.instructionVerified === true;
    const contextLabel = state.contextPending ? 'Fetching live evidence…' : state.contextError ? 'Unavailable' : account?.status === 'available' ? 'Confirmed account' : account?.status === 'not_found' ? 'Account not found' : 'RPC unavailable';
    const promotionLabel = state.contextPending ? 'Fetching live evidence…' : state.contextError || !promotion || promotion.status === 'unavailable' ? 'Unavailable'
      : paidCount ? 'Paid promotion recorded' : promotion.status === 'partial' ? 'Partial order response' : orderCount ? 'Order records returned' : 'No order records returned';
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
          verification ? el('div', { class: 'verification-result', role: 'status' }, el('strong', { text: verified ? 'Matching migration instruction confirmed' : `RPC result: ${verification.status.replaceAll('_', ' ')}` }),
            el('p', { class: 'small', text: verification.detail }), ...verification.instructions?.map(item => el('p', { class: 'small mono', text: `Destination pool ${item.poolAddress}` })) ?? [], receipt(verification.source)) : null,
          state.migrationError ? el('p', { class: 'field-error', role: 'alert', text: state.migrationError }) : null,
          receipt(migration?.source), el('details', {}, el('summary', { text: 'Verification coverage' }), el('p', { class: 'small muted', text: 'The pinned decoder verifies Pump.fun migration to PumpSwap. Raydium migration verification is not supported. A provider report or a successful transaction without the matching instruction remains unverified.' }))),
        el('article', { class: 'card forensic-card', 'aria-busy': String(state.contextPending) },
          el('h3', { text: 'DEX Screener Context' }), pill(promotionLabel),
          el('p', { text: state.contextPending ? 'Reading current promotion-order records for this exact mint.' : state.contextError || !promotion || promotion.status === 'unavailable' ? unavailable
            : paidCount ? `${paidCount} approved promotion order${paidCount === 1 ? '' : 's'} recorded by DEX Screener. The payer is not identified; this does not establish developer payment, organic demand or fraud.`
            : promotion.status === 'partial' ? 'Some records could not be validated. The usable subset cannot establish that no promotion orders exist.'
            : orderCount ? 'The provider returned order records. Pending, cancelled or rejected orders do not establish an approved promotion.'
            : 'The orders endpoint returned an empty list. This does not establish an organic launch or rule out promotions elsewhere.' }),
          ...(promotion?.orders ?? []).slice(0, 6).map(order => el('div', { class: 'promotion-row' }, el('span', { text: order.type }), pill(order.status ?? 'Status unknown'))),
          promotion?.status === 'partial' ? el('p', { class: 'small muted', text: 'Some provider records were invalid and excluded. Coverage is partial.' }) : null,
          el('p', { class: 'small muted', text: 'Order records only; a complete boost or advertising history is not established.' }), receipt(promotion?.source))),
      state.contextError ? el('button', { type: 'button', class: 'btn', disabled: state.contextPending || state.pending, onClick: () => extraCheck('context', '/api/context'), text: 'Retry supplementary checks' }) : null);
  }
  function render(target) {
    root = target;
    const input = el('input', { id: 'lookup-mint', name: 'mint', class: 'mono', autoComplete: 'off', spellcheck: 'false', value: state.address, placeholder: 'Paste a Solana token mint address', required: true, 'aria-describedby': 'lookup-error', onInput: e => { state.address = e.target.value; } });
    const form = el('form', { class: 'lookup-form', noValidate: '', onSubmit: event => { event.preventDefault(); lookup(input.value); } }, el('label', { for: 'lookup-mint', text: 'Token mint address' }), el('div', { class: 'lookup-input-row' }, el('div', { class: 'lookup-input' }, icon('lens', 20), input), el('button', { type: 'submit', class: 'btn primary', disabled: state.pending || !live }, state.pending ? icon('refresh', 18) : icon('lens', 18), state.pending ? 'Fetching evidence…' : 'Inspect token')),
      el('p', { class: 'field-error', id: 'lookup-error', role: 'alert', tabIndex: '-1', text: state.error ? `${state.error}${state.response ? ' The last successful snapshot is preserved below.' : ''}` : '' }));
    const main = el('section', { class: 'lookup-card card' }, form, el('div', { class: 'lookup-presets' }, el('span', { class: 'small muted', text: 'Quick lookup' }), ...[['USDC', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'], ['Wrapped SOL', 'So11111111111111111111111111111111111111112']].map(([name, mint]) => { const control = button(name, () => lookup(mint), 'preset'); control.disabled = state.pending || !live; return control; }),
      el('span', { class: 'lookup-scope small muted' }, external('Powered by CoinGecko API', 'https://www.coingecko.com/en/api'))));
    const report = state.response?.report;
    const content = !report ? el('div', { class: 'explorer-empty' }, el('div', { class: 'empty-lens' }, icon('lens', 32)), el('h2', { text: 'A clear view of the pools.' }), el('p', { text: 'Inspect liquidity, price agreement and data gaps for an exact mint.' }), el('div', { class: 'empty-capabilities' }, ...[['data', 'Pool liquidity'], ['shield', 'Authority checks'], ['file', 'Source evidence']].map(([glyph, text]) => el('span', {}, icon(glyph, 17), text))))
      : el('section', { class: state.pending ? 'snapshot is-loading' : 'snapshot', 'aria-busy': String(state.pending) },
        el('div', { class: 'token-heading' }, el('div', { class: 'token-identity' }, el('div', { class: 'token-avatar', text: report.facts.symbol.slice(0, 2).toUpperCase() }), el('div', {}, el('div', { class: 'token-name' }, el('h2', { id: 'token-title', tabIndex: '-1', text: report.facts.name }), pill(report.facts.symbol)), el('button', { class: 'address-copy', type: 'button', onClick: () => copyText(report.facts.address), 'aria-label': 'Copy inspected mint' }, el('code', { text: short(report.facts.address) }), icon('copy', 14)))),
          el('div', { class: 'snapshot-actions' }, el('span', { class: 'small muted', text: `${state.response.cache.hit ? 'Cached' : 'Retrieved'} ${date(report.completedAt)}` }), button('Export snapshot', download, '', 'file'))),
        el('div', { class: 'market-attribution' }, icon('data', 17), external('Powered by CoinGecko API', 'https://www.coingecko.com/en/api'), el('span', { class: 'small muted', text: 'GeckoTerminal onchain · live source receipts E1–E3' })),
        el('div', { class: 'metrics-grid' }, metric('Token price', price(report.facts.priceUsd), 'E2', 'CoinGecko reported USD price'), metric('Market cap', compactMoney(report.facts.marketCapUsd), 'E2', 'FDV kept separate', money(report.facts.marketCapUsd)), metric('Sampled liquidity', compactMoney(report.facts.sampledLiquidityUsd), 'E3', `${report.facts.poolCount} returned pools`, money(report.facts.sampledLiquidityUsd)), metric('Largest pool', compactMoney(report.facts.deepestPoolUsd), 'E3', 'Reported USD liquidity', money(report.facts.deepestPoolUsd))),
        forensicPanels(),
        el('section', { class: 'card results-panel' }, el('div', { class: 'results-header' }, el('nav', { class: 'tabs', 'aria-label': 'Token evidence' }, ...[['pools', 'Pools'], ['checks', 'Checks'], ['sources', 'Sources']].map(([key, title]) => el('button', { type: 'button', class: 'tab', 'aria-pressed': String(state.tab === key), onClick: () => { state.tab = key; render(root); root.querySelector(`.results-panel .tab[aria-pressed="true"]`)?.focus({ preventScroll: true }); }, text: title }))), el('span', { class: 'coverage-count', text: `${report.coverage.available} / 3 CoinGecko sources` })),
          state.tab === 'pools' ? poolsView(report) : state.tab === 'checks' ? checksView(report) : sourcesView(report)),
        el('p', { class: 'snapshot-caption', text: 'Snapshots are cached for up to 2 minutes. Source receipts preserve the actual capture times. No sample-data fallback.' }));
    root.replaceChildren(...[el('div', { class: 'page-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: 'Research / Solana' }), el('h1', { text: 'Token explorer' }), el('p', { class: 'muted', text: 'Follow the liquidity. Check the evidence.' })), pill(live ? 'Live lookup' : 'Offline walkthrough', live ? 'green' : 'neutral')), main,
      !live ? el('p', { class: 'panel-note', text: 'Live lookup is available on the published site and local workspace. This offline walkthrough contains saved investigations.' }) : null, content, ui.footer()].filter(Boolean));
  }
  return { render };
}
