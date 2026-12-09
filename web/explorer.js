// All figures come from a returned snapshot. This view never invents AI output.
export function selectPools(pools, query = '', sort = 'liquidity') {
  const selected = pools.filter(p => `${p.name} ${p.dex} ${p.address}`.toLowerCase().includes(query.toLowerCase()));
  if (sort === 'name') return selected.sort((a, b) => a.name.localeCompare(b.name));
  const field = sort === 'volume' ? 'volume24hUsd' : 'liquidityUsd';
  return selected.sort((a, b) => (b[field] ?? -1) - (a[field] ?? -1));
}

export function createExplorer(ui, { live, browserData = false, fetcher = fetch } = {}) {
  const { el, icon, button, pill, short, currency, date, external, copyText, toast } = ui;
  const state = { address: '', response: null, pending: false, error: '', tab: 'pools', query: '', sort: 'liquidity', pool: null, poolPending: false };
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
    state.address = address.trim(); state.error = ''; state.pending = true; state.pool = null; render(root);
    const request = ++generation;
    try { const data = await post('/api/research', { address: state.address }); if (request !== generation) return; state.response = data; state.query = ''; state.tab = 'pools'; }
    catch (error) { state.error = error.message; }
    finally { state.pending = false; if (!ui.isActive()) return; render(root); if (state.error) root.querySelector('#lookup-error')?.focus(); else root.querySelector('#token-title')?.focus({ preventScroll: true }); }
  }
  function sourceRef(id) { return button(id, () => { state.tab = 'sources'; render(root); root.querySelector(`#explorer-source-${id}`)?.focus(); }, 'source-ref'); }
  function metric(label, value, ref, note, exact = value) { return el('div', { class: 'metric' }, el('div', { class: 'metric-label' }, el('span', { text: label }), sourceRef(ref)), el('strong', { text: value, title: exact }), exact !== value ? el('span', { class: 'sr-only', text: `Exact reported value ${exact}.` }) : null, el('span', { class: 'small muted', text: note })); }
  function download() {
    const report = state.response.report;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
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
  function render(target) {
    root = target;
    const input = el('input', { id: 'lookup-mint', name: 'mint', class: 'mono', autoComplete: 'off', spellcheck: 'false', value: state.address, placeholder: 'Paste a Solana token mint address', required: true, 'aria-describedby': 'lookup-error', onInput: e => { state.address = e.target.value; } });
    const form = el('form', { class: 'lookup-form', noValidate: '', onSubmit: event => { event.preventDefault(); lookup(input.value); } }, el('label', { for: 'lookup-mint', text: 'Token mint address' }), el('div', { class: 'lookup-input-row' }, el('div', { class: 'lookup-input' }, icon('lens', 20), input), el('button', { type: 'submit', class: 'btn primary', disabled: state.pending || !live }, state.pending ? icon('refresh', 18) : icon('lens', 18), state.pending ? 'Fetching evidence…' : 'Inspect token')),
      el('p', { class: 'field-error', id: 'lookup-error', role: 'alert', tabIndex: '-1', text: state.error ? `${state.error}${state.response ? ' The last successful snapshot is preserved below.' : ''}` : '' }));
    const main = el('section', { class: 'lookup-card card' }, form, el('div', { class: 'lookup-presets' }, el('span', { class: 'small muted', text: 'Quick lookup' }), ...[['USDC', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'], ['Wrapped SOL', 'So11111111111111111111111111111111111111112']].map(([name, mint]) => { const control = button(name, () => lookup(mint), 'preset'); control.disabled = state.pending || !live; return control; }),
      el('span', { class: 'lookup-scope small muted', text: 'Solana · CoinGecko data' })));
    const report = state.response?.report;
    const content = !report ? el('div', { class: 'explorer-empty' }, el('div', { class: 'empty-lens' }, icon('lens', 32)), el('h2', { text: 'A clear view of the pools.' }), el('p', { text: 'Inspect liquidity, price agreement and data gaps for an exact mint.' }), el('div', { class: 'empty-capabilities' }, ...[['data', 'Pool liquidity'], ['shield', 'Authority checks'], ['file', 'Source evidence']].map(([glyph, text]) => el('span', {}, icon(glyph, 17), text))))
      : el('section', { class: state.pending ? 'snapshot is-loading' : 'snapshot', 'aria-busy': String(state.pending) },
        el('div', { class: 'token-heading' }, el('div', { class: 'token-identity' }, el('div', { class: 'token-avatar', text: report.facts.symbol.slice(0, 2).toUpperCase() }), el('div', {}, el('div', { class: 'token-name' }, el('h2', { id: 'token-title', tabIndex: '-1', text: report.facts.name }), pill(report.facts.symbol)), el('button', { class: 'address-copy', type: 'button', onClick: () => copyText(report.facts.address), 'aria-label': 'Copy inspected mint' }, el('code', { text: short(report.facts.address) }), icon('copy', 14)))),
          el('div', { class: 'snapshot-actions' }, el('span', { class: 'small muted', text: `${state.response.cache.hit ? 'Cached' : 'Retrieved'} ${date(report.completedAt)}` }), button('Export snapshot', download, '', 'file'))),
        el('div', { class: 'metrics-grid' }, metric('Token price', price(report.facts.priceUsd), 'E2', 'Reported USD price'), metric('Market cap', compactMoney(report.facts.marketCapUsd), 'E2', 'FDV kept separate', money(report.facts.marketCapUsd)), metric('Sampled liquidity', compactMoney(report.facts.sampledLiquidityUsd), 'E3', `${report.facts.poolCount} returned pools`, money(report.facts.sampledLiquidityUsd)), metric('Largest pool', compactMoney(report.facts.deepestPoolUsd), 'E3', 'Reported USD liquidity', money(report.facts.deepestPoolUsd))),
        el('section', { class: 'card results-panel' }, el('div', { class: 'results-header' }, el('nav', { class: 'tabs', 'aria-label': 'Token evidence' }, ...[['pools', 'Pools'], ['checks', 'Checks'], ['sources', 'Sources']].map(([key, title]) => el('button', { type: 'button', class: 'tab', 'aria-pressed': String(state.tab === key), onClick: () => { state.tab = key; render(root); root.querySelector(`.results-panel .tab[aria-pressed="true"]`)?.focus({ preventScroll: true }); }, text: title }))), el('span', { class: 'coverage-count', text: `${report.coverage.available} / 3 sources` })),
          state.tab === 'pools' ? poolsView(report) : state.tab === 'checks' ? checksView(report) : sourcesView(report)),
        el('p', { class: 'snapshot-caption', text: `${state.response.providerReads} new provider reads · Cached for up to 2 minutes · Source observations and rule-based checks` }));
    root.replaceChildren(...[el('div', { class: 'page-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: 'Research / Solana' }), el('h1', { text: 'Token explorer' }), el('p', { class: 'muted', text: 'Follow the liquidity. Check the evidence.' })), pill(live ? 'Live lookup' : 'Offline walkthrough', live ? 'green' : 'neutral')), main,
      !live ? el('p', { class: 'panel-note', text: 'Live lookup is available on the published site and local workspace. This offline walkthrough contains saved investigations.' }) : null, content, ui.footer()].filter(Boolean));
  }
  return { render };
}
