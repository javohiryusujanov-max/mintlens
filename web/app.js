import { createWorkspaceApi } from './api.js';
import { createExplorer, explorerHash } from './explorer.js';
const $ = selector => document.querySelector(selector);
const surface = document.querySelector('meta[name="mintlens-mode"]')?.content;
const hosted = surface === 'hosted';
const recorded = hosted || surface === 'recorded';
const paths = {
  lens: ['M10 17a7 7 0 1 1 5-12 7 7 0 0 1-5 12', 'm15 15 6 6'],
  cases: ['M9 4H4v16h16v-5', 'M9 9h7', 'M9 13h4', 'm16 3 5 5-8 8H8v-5z'],
  inbox: ['M4 4h16l2 12v4H2v-4z', 'M2 15h6l2 3h4l2-3h6'],
  plug: ['m8 3 2 4', 'm16 3-2 4', 'M6 7h12v4a6 6 0 0 1-12 0z', 'M12 17v5'],
  shield: ['m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6z', 'm8 12 3 3 5-6'],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 7v5l3 2'],
  check: ['m5 12 4 4L19 6'],
  question: ['M9 8a3 3 0 0 1 6 0c0 2-3 2-3 5', 'M12 17h.01', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20'],
  refresh: ['M20 8a8 8 0 1 0 0 8', 'M20 3v5h-5'],
  copy: ['M9 9h12v12H9z', 'M15 5V2H2v13h3'],
  file: ['M14 2H4v20h16V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h6'],
  close: ['m6 6 12 12', 'M18 6 6 18'],
  data: ['M3 4h18v16H3z', 'M3 9h18', 'M9 9v11'],
  plus: ['M12 5v14', 'M5 12h14'],
  settings: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 'm9 3 1-1h4l1 3 3 1 3 2v4l-3 2-1 3-2 3h-4l-2-3-3-1-1-2V8l3-2z'],
  chevron: ['m6 9 6 6 6-6'],
};
const icon = (name, size = 20) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
  for (const d of paths[name] ?? paths.file) { const path = document.createElementNS(svg.namespaceURI, 'path'); path.setAttribute('d', d); svg.append(path); }
  return svg;
};
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (['value', 'checked', 'selected', 'disabled', 'hidden', 'required', 'readOnly'].includes(key)) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat().filter(value => value !== null && value !== undefined));
  return node;
}
const button = (text, action, style = '', name) => el('button', { type: 'button', class: `btn ${style}`, onClick: action }, name ? icon(name, 17) : null, text);
const pill = (text, color = 'neutral') => el('span', { class: `badge ${color}`, text });
const short = value => typeof value === 'string' && value.length > 19 ? `${value.slice(0, 7)}…${value.slice(-7)}` : value ?? 'Unknown';
const human = value => (value ?? '').replaceAll('_', ' ');
const evidenceMode = mode => mode === 'replay' ? 'Recorded API evidence' : mode === 'live' ? 'Live API evidence' : `${human(mode)} evidence`;
const timezone = 'UTC';
const date = value => value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Not available';
const timestamp = value => el('time', { dateTime: value ?? '', title: value ?? '', text: date(value) });
const currency = value => typeof value === 'number' && Number.isFinite(value)
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value !== 0 && Math.abs(value) < .01 ? 8 : 2 }).format(value) : 'Unknown';
const factValue = fact => fact.unit === 'USD' ? fact.id.includes('price_usd')
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(fact.value)
  : currency(fact.value) : fact.unit === 'percent' ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(fact.value)}%` : String(fact.value);
const safeExternal = value => {
  try { const u = new URL(value); return u.protocol === 'https:' && (['www.geckoterminal.com', 'geckoterminal.com', 'solscan.io', 'explorer.solana.com', 'www.coingecko.com', 'docs.coingecko.com', 'dexscreener.com', 'pumpportal.fun', 'rugcheck.xyz'].includes(u.hostname)
    || u.hostname === 'github.com' && u.pathname.startsWith('/pump-fun/pump-public-docs/')) ? u.href : null; } catch { return null; }
};
const external = (text, url) => safeExternal(url) ? el('a', { href: safeExternal(url), target: '_blank', rel: 'noopener noreferrer', text }) : el('span', { class: 'muted', text: 'External reference unavailable' });
const findingTitles = { snapshot_reviewed: 'Selected pool checked', sample_changed: 'Returned sample changed', same_pool_change_observed: 'Matched-pool liquidity changed', insufficient_evidence: 'More evidence is needed', removal_events_observed: 'Removal records observed', withdraw_instruction_observed: 'Withdraw instruction observed', migration_instruction_observed: 'Migration instruction observed' };
const findingDescriptions = {
  snapshot_reviewed: 'A selected pool was checked against its own response. The snapshot does not establish a liquidity withdrawal.',
  sample_changed: 'The returned sample contains different pool identities. This does not establish a change in total market liquidity.',
  same_pool_change_observed: 'Reported USD liquidity changed across matched pools. Its cause remains unresolved.',
  insufficient_evidence: 'The available observations cannot establish the requested explanation.',
  removal_events_observed: 'CoinGecko returned provider-reported removal events in the requested interval. These records do not establish fraud or explain the entire net liquidity change.',
  withdraw_instruction_observed: 'A selected successful Solana transaction contains a matching PumpSwap withdraw instruction. The pinned decoder checks the pool and tokens; actual received quantities and the full net liquidity change remain unverified.',
  migration_instruction_observed: 'A selected successful Solana transaction contains a matching Pump.fun migrate instruction and destination pool. Migration alone does not establish safety or explain every liquidity change.',
};
const state = { workspace: null, route: '', run: null, tab: 'evidence', search: '', filter: 'all', incidentFilter: 'all', incidentId: null, csrfToken: null };
let pageRequest = 0;
let toastTimer;
function toast(text) { $('#toast').textContent = text; $('#toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4500); }
const api = createWorkspaceApi({ recorded, getToken: () => state.csrfToken });
const explorer = createExplorer({ el, icon, button, pill, short, currency, date, external, copyText, toast, footer, investigationEntry,
  onSelection: (mint, pool, { replace = false } = {}) => {
    if (state.route !== 'explorer') return;
    const hash = explorerHash(mint, pool);
    if (location.hash !== hash) history[replace || !location.hash || location.hash === '#explorer' ? 'replaceState' : 'pushState'](null, '', location.pathname + hash);
  }, isActive: () => state.route === 'explorer' }, { live: hosted || !recorded, autoLoad: hosted });
function notice(title, text, style = '') { return el('div', { class: `notice ${style}` }, el('strong', { text: title }), el('p', { text })); }
function empty(title, text, action) { return el('div', { class: 'empty' }, icon('lens', 28), el('h3', { text: title }), el('p', { text }), action); }
function heading(kicker, title, subtitle, glyph = 'lens') {
  return el('div', { class: 'page-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: kicker }), el('h1', { text: title }), el('p', { class: 'muted', text: subtitle })), el('div', { class: 'heading-icon' }, icon(glyph, 28)));
}
function footer() {
  return el('footer', { class: 'footer' }, el('span', {}, external('Powered by CoinGecko API', 'https://www.coingecko.com/en/api')),
    el('span', { text: `Solana · ${timezone}` }), recorded ? el('a', { href: '/about.html', text: 'About MintLens' }) : null);
}
function investigationEntry() {
  const stories = state.workspace?.demo?.stories ?? [];
  const story = stories.find(item => item.id === '3097245a-e160-46c8-9387-a9237c222b51') ?? stories[0];
  return el('section', { class: 'card agent-entry', 'aria-labelledby': 'agent-entry-title' },
    el('div', {}, el('div', { class: 'row' }, el('h2', { id: 'agent-entry-title', text: 'Recorded research workflow' }), pill(recorded ? 'Recorded AI runs' : 'Host AI workspace')),
      el('p', { class: 'agent-entry-flow', text: 'Research question · AI decisions · Checked sources · Cited memo' }),
      el('p', { class: 'small muted', text: recorded ? 'Explore original agent runs. New questions run in the local workspace; this explorer uses rules-based checks.' : 'Save a question, then let your existing AI client choose checks and record a cited conclusion. No background model runs in this page.' })),
    el('div', { class: 'agent-entry-actions' }, el('a', { class: 'btn primary', href: story ? `#case/${story.id}` : '#investigations' }, icon('cases', 17), story ? 'Open recorded investigation' : 'Open investigations'),
      el('a', { class: 'btn', href: recorded ? '#connection' : '#investigations', text: recorded ? 'Run your own locally' : 'New investigation' })));
}
function workspaceGuide() {
  const guide = el('details', { class: 'workspace-guide', id: 'workspace-guide' });
  const trigger = el('summary', { class: 'guide-trigger', 'aria-controls': 'workspace-guide-panel' }, 'Explore MintLens', icon('chevron', 15));
  const close = (focus = false) => { guide.open = false; if (focus) trigger.focus(); };
  const link = (href, glyph, title, description) => el('a', { href, class: 'guide-link', onClick: () => close() },
    el('span', { class: 'guide-icon' }, icon(glyph, 21)), el('span', {}, el('strong', { text: title }), el('span', { text: description })));
  guide.append(trigger, el('div', { class: 'guide-panel', id: 'workspace-guide-panel' },
    el('nav', { class: 'guide-tools', 'aria-label': 'Explore MintLens' }, el('p', { class: 'eyebrow', text: 'What do you want to check?' }),
      link('#explorer', 'lens', 'Inspect a token', 'Compare pools, price history, indicative buy quotes and source evidence.'),
      link('#investigations', 'cases', recorded ? 'Case studies' : 'Investigations', recorded ? 'Read historical checks, evidence and conclusions.' : 'Queue a research question and follow the host AI’s evidence checks.'),
      link('#incidents', 'inbox', recorded ? 'Recorded alert example' : 'Incident inbox', recorded ? 'Advanced example: inspect a saved liquidity alert and its review.' : 'Review saved liquidity alerts and their evidence.'),
      link('#connection', 'plug', 'Setup & help', 'Understand the data, coverage limits and local agent workflow.'),
      el('a', { class: 'guide-about', href: '/about.html', text: 'About MintLens and its evidence' })),
    el('aside', { class: 'guide-feature', 'aria-label': 'Featured recorded investigation' },
      pill('Recorded AI investigation'),
      el('div', { class: 'guide-case-path', 'aria-hidden': 'true' }, icon('question', 23), el('span', { text: '→' }), icon('data', 23), el('span', { text: '→' }), icon('file', 23)),
      el('h2', { text: 'A different pool sample. A different conclusion.' }),
      el('p', { text: 'Follow a real USDC investigation: the agent checks pool identities before interpreting a change in reported liquidity.' }),
      el('a', { class: 'btn', href: '#case/3097245a-e160-46c8-9387-a9237c222b51', onClick: () => close() }, 'Follow the investigation'),
      el('span', { class: 'small muted', text: 'Dated evidence · Recorded decisions · Cited memo' }))));
  guide.addEventListener('keydown', event => {
    if (event.key === 'Escape' && guide.open) { event.preventDefault(); close(true); }
  });
  return guide;
}
function shell() {
  const navigation = el('nav', { class: 'navigation' + (recorded ? ' public-navigation' : ''), 'aria-label': 'Workspace' });
  const routes = [['explorer', 'Token explorer', 'lens'], ['investigations', recorded ? 'Case studies' : 'Investigations', 'cases'], ...(!recorded ? [['incidents', 'Incident inbox', 'inbox']] : [])];
  for (const [route, name, glyph] of routes) {
    navigation.append(el('a', { href: `#${route}`, class: 'nav-link', id: `nav-${route}` }, icon(glyph), el('span', { text: name }), route === 'explorer' ? null : el('span', { class: 'nav-count', id: `count-${route}`, text: '0' })));
  }
  $('#app').replaceChildren(el('div', { class: 'shell' },
    el('aside', { class: 'sidebar' }, el('a', { href: '#explorer', class: 'brand' }, el('img', { src: '/mark.svg', alt: '', width: '34', height: '34' }), el('strong', { text: 'MintLens' })), el('span', { class: 'brand-sub', text: 'Solana research' }), navigation,
      recorded ? el('details', { class: 'sidebar-advanced' }, el('summary', { text: 'Advanced examples' }), el('a', { href: '#incidents', class: 'nav-link', id: 'nav-incidents' }, icon('inbox'), el('span', { text: 'Recorded alerts' }), el('span', { class: 'nav-count', id: 'count-incidents', text: '0' }))) : null,
      el('div', { class: 'sidebar-bottom' }, el('a', { href: '#connection', class: 'nav-link', id: 'nav-connection', 'aria-label': 'Settings & help' }, icon('settings'), el('span', { text: 'Settings & help' })), el('div', { class: 'sidebar-provider' }, icon('data', 15), 'CoinGecko onchain data'))),
    el('div', { class: 'workspace' }, el('header', { class: 'topbar' }, el('div', { class: 'topbar-left' }, workspaceGuide(), el('span', { class: 'divider' }), el('span', { id: 'terminal-indicator', class: 'terminal-indicator', text: 'SOLANA MAINNET · ON DEMAND', title: 'On-demand evidence snapshots; no continuous market stream.' })),
      el('div', { class: 'topbar-right' }, el('span', { class: 'local-pill', text: hosted ? 'Public workspace' : recorded ? 'Offline examples' : 'Local workspace' }), el('span', { id: 'synced', class: 'small muted', text: '' }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Refresh saved evidence', onClick: () => refresh(true) }, icon('refresh', 18)))),
      el('div', { id: 'connection-error', hidden: true }), el('main', { class: 'main', id: 'main', tabIndex: '-1' }))));
}
function updateCounts() {
  $('#count-investigations').textContent = state.workspace.investigations.length;
  $('#count-incidents').textContent = state.workspace.incidents.incidents.filter(item => ['open', 'needs_review'].includes(item.status)).length;
  for (const route of ['explorer', 'investigations', 'incidents', 'connection']) {
    const current = state.route.startsWith('case/') ? 'investigations' : state.route;
    if (route === current) { $(`#nav-${route}`).setAttribute('aria-current', 'page'); const group = $(`#nav-${route}`).closest('details'); if (group) group.open = true; } else $(`#nav-${route}`).removeAttribute('aria-current');
  }
}
const statusBadge = run => run.status === 'completed' ? pill('Memo ready', 'green') : run.status === 'queued' ? pill('Waiting for AI', 'amber')
  : (Date.parse(run.expiresAt) <= Date.now() || (run.stopReasons ?? []).length) ? pill('Ready to close', 'amber') : pill('AI review needed', 'blue');
function renderHome() {
  if (recorded) { renderDemoHome(); return; }
  const form = el('form', { id: 'question-form', noValidate: '' });
  const mint = el('input', { id: 'mint', name: 'mint', class: 'mono', autoComplete: 'off', spellcheck: 'false', placeholder: 'Paste the exact Solana mint address', 'aria-describedby': 'mint-help mint-error', required: true });
  const goal = el('textarea', { id: 'question', name: 'question', placeholder: 'Did pool liquidity actually leave, or did the reported USD value change?', maxLength: '1600', 'aria-describedby': 'question-help question-error', required: true });
  const errorMint = el('p', { class: 'field-error', id: 'mint-error' });
  const errorGoal = el('p', { class: 'field-error', id: 'question-error' });
  const submit = el('button', { type: 'submit', class: 'btn primary' }, icon('plus', 17), 'Create investigation');
  const useExample = (address, question) => { mint.value = address; goal.value = question; mint.removeAttribute('aria-invalid'); goal.removeAttribute('aria-invalid'); errorMint.textContent = ''; errorGoal.textContent = ''; goal.focus(); };
  form.append(
    el('div', { class: 'field' }, el('label', { for: 'mint', text: 'Solana mint address' }), mint, el('p', { class: 'field-help', id: 'mint-help', text: 'An exact mint keeps tokens with the same symbol separate.' }), errorMint,
      el('div', { class: 'examples' },
        el('button', { type: 'button', class: 'example', onClick: () => useExample('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Review the current USDC pool sample. Choose a useful pool follow-up and explain which liquidity-change claims the available evidence can support.'), text: 'Try USDC' }),
        el('button', { type: 'button', class: 'example', onClick: () => useExample('So11111111111111111111111111111111111111112', 'Review the current wrapped SOL pool sample and verify one relevant pool. Explain the limits of using reported USD liquidity to infer withdrawals.'), text: 'Try wrapped SOL' }))),
    el('div', { class: 'field' }, el('label', { for: 'question', text: 'What do you want to find out?' }), goal, el('p', { class: 'field-help', id: 'question-help', text: 'Ask about a specific issue. Include dates if you are investigating a past event.' }), errorGoal),
    el('div', { class: 'form-footer' }, el('p', { class: 'muted', text: 'Saved locally. API reads begin when your AI client starts.' }), submit));
  form.addEventListener('submit', async event => {
    event.preventDefault(); errorMint.textContent = ''; errorGoal.textContent = '';
    const mintValid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint.value.trim());
    const goalValid = goal.value.trim().length >= 15;
    mint.setAttribute('aria-invalid', String(!mintValid)); goal.setAttribute('aria-invalid', String(!goalValid));
    if (!mintValid) errorMint.textContent = 'Enter a complete Solana mint address using base58 characters.';
    if (!goalValid) errorGoal.textContent = 'Add a specific question with at least 15 characters.';
    if (!mintValid || !goalValid) { (!mintValid ? mint : goal).focus(); return; }
    submit.disabled = true; submit.textContent = 'Saving question…';
    try {
      const run = await api('/api/investigations', { address: mint.value.trim(), goal: goal.value.trim() });
      form.closest('dialog')?.close(); await refresh(); location.hash = `case/${run.id}`;
    } catch (error) {
      const invalidMint = /mint address|mint must/i.test(error.message);
      const message = invalidMint ? errorMint : errorGoal; const field = invalidMint ? mint : goal;
      message.textContent = error.message; message.setAttribute('role', 'alert'); field.setAttribute('aria-invalid', 'true'); field.focus();
    }
    finally { submit.disabled = false; submit.replaceChildren(icon('plus', 17), 'Create investigation'); }
  });
  const create = () => {
    const dialog = el('dialog', { class: 'new-case-dialog', 'aria-labelledby': 'new-title' }, el('div', { class: 'dialog-heading' }, el('h2', { id: 'new-title', text: 'New investigation' }), button('Close', () => dialog.close(), '', 'close')), form);
    document.body.append(dialog); dialog.addEventListener('close', () => dialog.remove()); dialog.showModal(); mint.focus();
  };
  $('#main').replaceChildren(el('div', { class: 'page-heading' }, el('div', {}, el('p', { class: 'eyebrow', text: 'Workspace / Investigations' }), el('h1', { text: 'Investigations' }), el('p', { class: 'muted', text: 'Questions, checked evidence and cited conclusions.' })), button('New investigation', create, 'primary', 'plus')),
    caseToolbar(), el('div', { class: 'case-list', id: 'case-list' }), footer());
  $('.toolbar select').value = state.filter; renderCaseList();
}
function caseToolbar() {
  return el('div', { class: 'toolbar case-toolbar' }, el('input', { type: 'search', value: state.search, placeholder: 'Search by question or mint', 'aria-label': recorded ? 'Search Case studies' : 'Search investigations', onInput: event => { state.search = event.target.value; renderCaseList(); } }),
    recorded ? null : el('select', { 'aria-label': 'Filter investigations', onChange: event => { state.filter = event.target.value; renderCaseList(); } }, ...[['all', 'All investigations'], ['waiting', 'Needs AI review'], ['completed', 'Memo ready']].map(([value, text]) => el('option', { value, text }))), el('span', { class: 'small muted', id: 'case-count' }));
}
function renderDemoHome() {
  $('#main').replaceChildren(el('div', { class: 'page-heading' }, el('div', {}, el('h1', { text: 'Case studies' }), el('p', { class: 'muted', text: 'Historical checks, supporting evidence and conclusions. Captures retain their original dates.' }))),
    caseToolbar(), el('div', { class: 'case-list', id: 'case-list' }),
    el('p', { class: 'archive-note muted', text: 'Read-only historical records. Values retain their original capture dates.' }), footer());
  renderCaseList();
}
function caseStudyStory(run) {
  const original = state.workspace.demo?.stories.find(story => story.id === run.id);
  const plain = {
    '3097245a-e160-46c8-9387-a9237c222b51': { title: 'Did USDC liquidity really leave?', description: 'Compared matching pool identities; sample changes alone do not establish withdrawals.' },
    'd4698f84-ed6d-48f5-ae52-edbe00c10b7e': { title: 'Can this removal report be verified on-chain?', description: 'Cross-checked a historical transaction reference; unavailable RPC history leaves confirmation unresolved.' },
    'df35e80a-18b2-44bd-902c-b815ee959591': { title: 'What does a liquidity removal record actually show?', description: 'Examined a dated removal record; its effect on overall liquidity remains unresolved.' },
  };
  return recorded && plain[run.id] ? { ...original, ...plain[run.id] } : original;
}
function renderCaseList() {
  if (!$('#case-list')) return;
  const all = state.workspace.investigations;
  const rows = all.filter(run => (state.filter === 'all' || (state.filter === 'completed' ? run.status === 'completed' : run.status !== 'completed'))
    && `${run.goal} ${run.address}`.toLowerCase().includes(state.search.toLowerCase()));
  $('#case-count').textContent = `${rows.length} ${rows.length === 1 ? 'case' : 'cases'}${state.workspace.omitted ? ` · ${state.workspace.omitted} older omitted` : ''}`;
  $('#case-list').replaceChildren(...(rows.length ? rows.map(run => {
    const story = caseStudyStory(run);
    return el('a', { class: 'card case-row', href: `#case/${run.id}` }, el('div', { class: 'case-row-icon' }, icon('file', 22)),
      el('div', { class: 'case-info' }, el('p', { class: 'case-title', text: story?.title ?? run.goal }), story ? el('p', { class: 'case-description', text: story.description }) : null,
        el('div', { class: 'case-meta' }, el('span', { class: 'mono', title: run.address, text: short(run.address) }), timestamp(run.createdAt))),
      el('div', { class: 'case-right' }, statusBadge(run), el('span', { class: 'muted', text: `${run.providerReads} / ${run.maxProviderReads} reads · ${recorded ? 'Recorded' : human(run.mode)}` })));
  }) : [empty(all.length ? 'No matching investigations' : 'No investigations yet', all.length ? 'Try another search or status.' : 'Create an investigation to start a focused question.')]),
    ...(state.workspace.unreadable ? [notice('Some saved files need attention', `${state.workspace.unreadable} saved records could not be read.`, 'amber')] : []));
}
async function copyText(text, options = {}) {
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard.'); }
  catch { promptDialog(text, options); }
}
function promptDialog(text, { title = 'Copy value', description = 'Clipboard access is unavailable. Select and copy the value below.', label = 'Value to copy' } = {}) {
  const dialog = el('dialog', {}, el('div', { class: 'dialog-heading' }, el('h2', { text: title })), el('p', { text: description }));
  const content = el('textarea', { class: 'prompt-text mono', readOnly: true, value: text, 'aria-label': label });
  dialog.append(content, el('div', { class: 'dialog-actions' }, button('Close', () => dialog.close()), button('Select value', () => { content.focus(); content.select(); }, 'primary')));
  document.body.append(dialog); dialog.addEventListener('close', () => dialog.remove()); dialog.showModal(); content.focus(); content.select();
}
async function copyPrompt(id) {
  try { const prompt = await api(`/api/investigations/${id}/prompt`); await copyText(prompt.text, { title: 'Continue in your AI client', description: 'Copy this prompt into your AI client connected to MintLens.', label: 'AI client prompt' }); }
  catch (error) { toast(error.message); }
}
function summaryStat(label, value, note, compact = false) { return el('div', { class: 'summary-stat' }, el('dt', { text: label }), el('dd', { class: compact ? 'compact' : '', text: value }), el('small', { text: note })); }
function renderCase(run) {
  const root = $('#main');
  const oldFocus = root.contains(document.activeElement) ? document.activeElement.id : null;
  state.run = run;
  const queued = run.status === 'queued';
  const completed = run.status === 'completed';
  const body = el('div', { class: 'evidence-body', id: 'case-body' });
  const tabs = el('nav', { class: 'tabs', 'aria-label': 'Investigation sections' });
  for (const [key, title] of [['memo', 'Overview'], ['evidence', 'Evidence'], ['decisions', 'AI decisions']]) tabs.append(el('button', { type: 'button', id: `tab-${key}`, class: 'tab', 'aria-pressed': String(state.tab === key), onClick: () => { state.tab = key; renderCase(run); } }, title));
  const callout = queued ? notice('Question saved · waiting for AI', 'Copy the case prompt into your Codex chat to begin. No reads used.')
    : !completed ? notice((run.stopReasons ?? []).length ? 'Ready for an honest conclusion' : 'Evidence collected · AI review needed', (run.stopReasons ?? []).length ? 'Further checks have stopped. Your AI client can still read the saved facts and close a memo without making more requests.' : 'Your AI client chooses the next useful check. The page shows saved progress; it does not run a model in the background.') : null;
  const header = el('div', { class: 'page-heading case-heading' },
    el('div', {}, el('div', { class: 'coverage' }, statusBadge(run), pill(queued ? 'Data collection not started' : evidenceMode(run.mode)),
      (run.eventQueries ?? []).some(query => query.historical) ? pill('Historical event window', 'amber') : null), el('h1', { text: caseStudyStory(run)?.title ?? run.goal }),
      recorded ? el('p', { class: 'case-recorded-date', text: `Recorded ${date(run.recordedAt ?? state.workspace.demo.recordedAt)} · Original recorded run` }) : null,
      el('div', { class: 'address-line' }, el('code', { text: run.address }), el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Copy mint address', onClick: () => copyText(run.address) }, icon('copy', 16)))),
    el('div', { class: 'case-actions' }, button('Copy investigation link', () => copyText(new URL(location.pathname + '#case/' + run.id, location.origin).href), '', 'copy'), completed ? el('a', { class: 'btn primary', href: run.result.memoUrl }, icon('file', 16), 'Download memo') : button('Copy Codex prompt', () => copyPrompt(run.id), 'primary', 'copy')));
  const followups = run.decisions?.filter(d => !['goal','finish'].includes(d.kind)).length ?? 0;
  const stages = el('section', { class: 'card investigation-stages', 'aria-label': recorded ? 'Recorded AI investigation workflow' : 'AI investigation workflow' },
    el('div', { class: 'investigation-question' }, el('h2', { text: 'Original research question' }), el('p', { text: run.goal })),
    el('div', { class: 'investigation-stage-actions' }, ...[['decisions', 'Check rationale', `${followups} recorded follow-up${followups === 1 ? '' : 's'}`], ['evidence', 'Evidence', `${run.sources?.length ?? 0} source responses`], ['memo', 'Conclusion', completed ? 'Read the conclusion and limits' : 'Conclusion pending']].map(([tab, label, note]) =>
      el('button', { type: 'button', class: 'stage-action', 'aria-pressed': String(state.tab === tab), onClick: () => { state.tab = tab; renderCase(run); const panel = $('#case-body'); panel.focus({ preventScroll: true }); panel.scrollIntoView({ block: 'start', behavior: 'instant' }); } }, el('strong', { text: label }), el('span', { class: 'small muted', text: note })))));
  body.tabIndex = -1;
  root.replaceChildren(el('a', { class: 'btn back', href: '#investigations', text: recorded ? 'All Case studies' : 'All investigations' }), header, ...(callout ? [callout] : []), stages,
    el('dl', { class: 'card summary-grid' }, summaryStat(recorded ? 'Original provider reads' : 'Provider requests', `${run.providerReads} / ${run.maxProviderReads}`, recorded ? 'Replay uses no new reads' : queued ? 'No requests spent while waiting' : 'Includes event pages, stream sessions and failures'),
      summaryStat('Checked sources', String(run.sources?.length ?? 0), 'Available source responses'), summaryStat(queued ? 'Question saved' : 'Investigation started', date(queued ? run.queuedAt ?? run.createdAt : run.startedAt), timezone, true)),
    el('div', { class: 'case-grid' }, el('section', { class: 'card' }, recorded ? null : tabs, body), timeline(run)), footer());
  if (state.tab === 'memo') renderMemo(body, run);
  else if (state.tab === 'decisions') renderDecisions(body, run);
  else renderEvidence(body, run);
  if (oldFocus) document.getElementById(oldFocus)?.focus({ preventScroll: true });
}
function timeline(run) {
  const items = [activity('Question saved', 'Exact mint and a focused research goal.', run.queuedAt ?? run.startedAt ?? run.createdAt)];
  if (run.status !== 'queued') {
    items.push(activity('Initial evidence collected', `${(run.sources ?? []).filter(s => /^E\d+$/.test(s.id)).length} available initial sources.`, run.startedAt));
    for (const decision of (run.decisions ?? []).filter(d => !['goal', 'finish'].includes(d.kind))) items.push(activity(human(decision.kind), decision.rationale, decision.at));
  }
  items.push(activity(run.status === 'completed' ? 'Cited memo saved' : 'AI conclusion pending', run.status === 'completed' ? findingTitles[run.result.finding] : 'Your existing AI client chooses and records the conclusion.', run.decisions?.findLast(d => d.kind === 'finish')?.at, run.status !== 'completed'));
  return el('aside', { class: 'card timeline-card' }, el('h2', { text: 'Case activity' }), el('ol', { class: 'timeline' }, ...items), el('details', { class: 'case-question' }, el('summary', { text: 'Original research question' }), el('p', { text: run.goal })));
}
function activity(title, text, at, pending = false) { return el('li', { class: pending ? 'pending' : '' }, el('strong', { text: title }), el('p', { text }), at ? timestamp(at) : null); }
function humanSource(id) {
  const names = { E1:'CoinGecko Metadata', E2:'CoinGecko Market', E3:'CoinGecko Pools', B3:'CoinGecko Previous Snapshot', F1:'CoinGecko Checked Pool', C1:'CoinGecko Candles', J1:'Jupiter', G1:'RugCheck', R1:'Solana RPC', R2:'Solana RPC Migration', D1:'DEX Screener', L1:'CoinGecko Liquidity Events', M1:'PumpPortal' };
  return names[id] ?? 'Provider evidence';
}
function factTable(facts) {
  if (!facts.length) return empty('No checked figures yet', 'Missing values remain unknown. They are never replaced with zero.');
  return el('div', { class: 'table-wrap', tabIndex: '0', 'aria-label': 'Checked observations, scroll horizontally if needed' }, el('table', {},
    el('thead', {}, el('tr', {}, ...['Observation', 'Reported value', 'Source'].map(text => el('th', { scope: 'col', text })))),
    el('tbody', {}, ...facts.map(fact => el('tr', {},
      el('td', {}, el('span', { class: 'fact-label', title: fact.label, text: fact.label.replace(/[1-9A-HJ-NP-Za-km-z]{32,44}/g, short) })), el('td', { class: 'value' }, factValue(fact), fact.unit === 'USD' && /liquidity/i.test(fact.label) && fact.value > 1000000000 ? el('span', { class: 'badge amber liquidity-anomaly', text: state.run?.pools?.some(p => p.dex?.includes('clmm') && p.liquidityUsd > 1000000000) ? 'Inflated CLMM liquidity · depth unverified' : 'Reported liquidity anomaly · depth unverified', title: 'Exceptionally large provider-reported balance. Executable depth and active CLMM tick ranges are not established.' }) : null),
      el('td', {}, ...[...new Set(fact.refs.map(ref => ref.sourceId))].map(id => el('button', { type: 'button', class: 'source-ref', 'aria-label': `View ${humanSource(id)}`, onClick: () => showSource(id) }, humanSource(id)))))))));
}
function showSource(id) {
  if (state.tab !== 'evidence') { state.tab = 'evidence'; renderCase(state.run); }
  const target = document.getElementById(`source-${id}`);
  if (target) { target.open = true; target.scrollIntoView({ block: 'center' }); target.querySelector('summary').focus({ preventScroll: true }); }
}
function sourcesPanel(sources) {
  return el('section', {}, el('h3', { text: 'Sources you can inspect' }), ...sources.map(source => el('details', { class: 'source-card', id: `source-${source.id}` },
    el('summary', { text: humanSource(source.id) }), el('p', {}, 'Captured ', timestamp(source.capturedAt)), el('p', {}, el('code', { text: source.endpoint })),
    external('Open provider reference', source.url), el('p', {}, 'Response fingerprint · ', el('code', { text: source.sha256 ?? 'Unavailable' })))));
}
function limitsPanel(limits) { return el('section', {}, el('h3', { text: 'Limits and unanswered questions' }), el('ul', { class: 'limit-list' }, ...limits.map(text => el('li', { text: text.replace(/\b(?:E[123]|B3|F1|C1|J1|G1|R[123]|D1|L1|M1)\b/g, humanSource) })))); }
function renderEvidence(body, run) {
  if (run.status === 'queued') { body.append(empty('Evidence starts with your AI client', 'Copy the case prompt into Codex. It will collect the first sources, decide which checks help, and save its conclusion. Refreshing this page makes no provider requests.', button('Copy Codex prompt', () => copyPrompt(run.id), 'primary', 'copy'))); return; }
  if (run.initialError) body.append(notice('Initial evidence unavailable', run.initialError, 'amber'));
  if (run.comparison) {
    const sample = run.comparison.sample;
    body.append(el('section', {}, el('h3', { text: 'Keep the comparison like for like' }), el('p', { class: 'muted', text: 'First-page pool samples can change membership. Only matching pool identities are compared.' }),
      el('div', { class: 'scope-grid' }, ...[[sample.matchedPoolCount, 'Matched pools'], [sample.addedPools.length, 'Added to sample'], [sample.removedPools.length, 'Missing from sample']].map(([value, text]) => el('div', {}, el('strong', { text: String(value) }), el('span', { text })))),
      el('p', { class: 'muted', text: `Baseline captured ${date(run.baselineCapturedAt)}. Added or missing pool identities do not prove transfers.` })));
  }
  body.append(el('section', {}, el('h3', { text: 'Checked observations' }), el('p', { class: 'muted', text: 'Select a source reference to inspect its endpoint and capture time. Individual pool values are in Pool coverage below.' }), factTable((run.facts ?? []).filter(fact => !fact.id.startsWith('pool.')))));
  if ((run.eventQueries ?? []).length) body.append(el('section', {}, el('h3', { text: 'Liquidity-event checks' }), ...run.eventQueries.map(query => eventQuery(query))));
  body.append(...additionalChecks(run));
  body.append(el('section', {}, el('h3', { text: 'Pool coverage' }), el('p', { class: 'muted', text: 'Event reads support PumpSwap and Meteora DAMM v2. Other venues retain snapshot coverage.' }),
    el('details', { class: 'source-card' }, el('summary', { text: `${run.poolCount ?? run.pools.length} sampled pools · ${run.followups.filter(item => item.status === 'available').length} checked separately` }),
    run.omittedPools ? el('p', { text: `This curated recording includes the checked pool only. ${run.omittedPools} other sample entries are omitted.` }) : null,
    ...(run.pools ?? []).map(pool => {
      const followup = run.followups.find(item => item.poolAddress === pool.address);
      const supported = ['pumpswap', 'meteora-damm-v2'].includes(pool.dex);
      return el('div', { class: 'pool-row' }, el('div', { class: 'row' }, el('strong', { text: pool.name ?? short(pool.address) }), pill(followup?.status === 'available' ? 'Pool checked' : 'Sample only', followup?.status === 'available' ? 'green' : 'neutral')),
        el('code', { class: 'mono', text: pool.address }), el('div', { class: 'row' }, el('span', { class: 'muted', text: `${pool.dex ?? 'Unknown venue'} · ${supported ? 'Event venue supported' : 'Event venue unsupported'}` }), el('span', { class: 'small', text: currency(pool.liquidityUsd) }), pool.dex?.includes('clmm') && pool.liquidityUsd > 100000000 ? pill('Inflated CLMM liquidity · reported balance', 'amber') : null));
    }))));
  body.append(sourcesPanel(run.sources ?? []), limitsPanel(run.limitations ?? []));
}
function eventQuery(query) {
  const report = query.report;
  return el('div', { class: 'pool-row' }, el('div', { class: 'coverage' }, pill(human(query.status), report?.coverage.complete ? 'green' : 'amber'), query.historical ? pill('Historical interval', 'amber') : null),
    el('p', { class: 'small', text: `${date(query.window.since)} to ${date(query.window.until)}` }), el('code', { class: 'mono', text: query.poolAddress }),
    report ? el('div', {}, el('p', { class: 'small', text: `${report.summary.removals} removal records · ${report.summary.additions} addition records in validated returned data.` }),
      el('p', { class: 'muted', text: report.coverage.complete ? 'Provider pagination ended. This describes returned provider records.' : 'Partial coverage. These counts cannot rule out unseen events.' }),
      ...report.events.map(event => el('div', { class: 'event-record' }, el('p', { text: `${human(event.kind)} · ${date(event.timestamp)}` }), external('Open transaction reference', event.transactionUrl))),
      report.omittedEvents ? el('p', { class: 'muted', text: `${report.omittedEvents} more records omitted from this view.` }) : null)
      : el('p', { class: 'muted', text: 'No usable event coverage. This does not mean no removals occurred.' }));
}
function additionalChecks(run) {
  const sections = [];
  const sourceButton = entry => entry.report?.source ? el('button', { type: 'button', class: 'source-ref', 'aria-label': `View ${humanSource(entry.id)}`, onClick: () => showSource(entry.id) }, humanSource(entry.id)) : null;
  const unavailable = entry => el('p', { class: 'muted', text: entry.status === 'pending' ? 'The source check is in progress.' : 'No usable response. This attempt remains in the request count.' });
  if (run.transactionChecks?.length) sections.push(el('section', {}, el('h3', { text: 'Onchain transaction checks' }), ...run.transactionChecks.map(entry => {
    const report = entry.report;
    return el('div', { class: 'pool-row' }, el('div', { class: 'coverage' }, pill(human(entry.status), report?.instructionVerified ? 'green' : 'amber'), sourceButton(entry)),
      report ? el('div', {}, external('Open checked transaction', report.source.url), el('p', { class: 'small', text: report.detail ?? report.scope }),
        el('details', { class: 'source-card' }, el('summary', { text: 'Verification details' }),
          el('p', { text: report.slot === null ? 'Slot unavailable' : `RPC slot ${report.slot}` }), report.blockTime ? el('p', {}, 'Chain timestamp ', timestamp(report.blockTime)) : null,
          ...report.instructions.slice(0, 10).map(instruction => el('p', {}, `${human(instruction.kind)} · pool `, el('code', { class: 'mono', text: instruction.poolAddress }))),
          report.decoder ? external('Inspect pinned decoder reference', report.decoder.url) : null,
          ...(report.conflicts ?? []).map(value => el('p', { text: `Conflict: ${human(value)}` })))) : unavailable(entry));
  })));
  if (run.migrationObservations?.length) sections.push(el('section', {}, el('h3', { text: 'Migration observations' }), ...run.migrationObservations.map(entry => {
    const report = entry.report;
    return el('div', { class: 'pool-row' }, el('div', { class: 'coverage' }, pill(human(entry.status), 'neutral'), sourceButton(entry)),
      report ? el('div', {}, el('p', { class: 'small', text: `${date(report.window.since)} to ${date(report.window.until)}` }),
        el('p', { text: report.acknowledgedAt ? `${report.records.length} matching provider reports received.` : 'No acknowledged observation window.' }),
        el('p', { class: 'muted', text: 'Current observation only. Earlier migrations and missing coverage remain unknown.' }),
        ...report.records.slice(0, 10).map(record => el('p', {}, external('Inspect migration reference', record.transactionUrl), ' · received ', timestamp(record.observedAt)))) : unavailable(entry));
  })));
  if (run.promotionChecks?.length) sections.push(el('section', {}, el('h3', { text: 'Promotion context' }), ...run.promotionChecks.map(entry => {
    const report = entry.report;
    return el('div', { class: 'pool-row' }, el('div', { class: 'coverage' }, pill(human(entry.status), 'neutral'), sourceButton(entry)),
      report ? el('div', {}, el('p', { text: `${report.orders.length} valid promotion-order records returned.` }),
        ...report.orders.slice(0, 10).map(order => el('p', { class: 'small', text: `${order.type} · ${human(order.status) || 'Status unknown'}` })),
        el('p', { class: 'muted', text: 'Records do not establish who paid or prove deception. An empty response does not establish an organic launch.' })) : unavailable(entry));
  })));
  return sections;
}
function renderDecisions(body, run) {
  const decisions = run.decisions ?? [];
  if (!decisions.length) { body.append(empty('No AI decisions recorded', 'This question is waiting for your existing AI client.')); return; }
  body.append(el('p', { class: 'section-caption', text: 'Recorded client reasoning. Checked values are in Evidence.' }));
  body.append(...decisions.map(decision => el('div', { class: 'decision' }, el('p', { class: 'eyebrow', text: human(decision.kind) }), el('p', { text: decision.rationale }), el('p', { class: 'small muted' }, timestamp(decision.at)))));
}
function renderMemo(body, run) {
  if (run.status !== 'completed') { body.append(empty('The memo is waiting for AI review', 'Your AI client needs to select checked facts and a supported finding before the memo is available.', button('Copy Codex prompt', () => copyPrompt(run.id), 'primary', 'copy'))); return; }
  const result = run.result;
  body.append(el('section', { class: 'finding' }, el('p', { class: 'eyebrow', text: 'Checked finding' }), el('h2', { text: findingTitles[result.finding] ?? human(result.finding) }), el('p', { text: findingDescriptions[result.finding] }), pill('Cause unresolved', 'neutral')),
    el('section', { class: 'reason' }, el('h3', { text: 'Interpretation' }), el('p', { text: result.rationale }), null),
    el('section', {}, el('h3', { text: 'Observations supporting this memo' }), factTable((run.facts ?? []).filter(fact => result.factIds.includes(fact.id)))),
    ...((run.eventQueries ?? []).length ? [el('section', {}, el('h3', { text: 'Event windows and returned records' }), ...run.eventQueries.map(eventQuery))] : []),
    ...additionalChecks(run),
    limitsPanel(run.limitations ?? []), el('section', {}, el('a', { class: 'btn', href: result.memoUrl }, icon('file', 17), 'Download cited Markdown memo')));
}
const incidentStatus = incident => pill(human(incident.status), incident.status === 'resolved' ? 'green' : incident.status === 'needs_review' ? 'red' : 'amber');
function renderIncidents() {
  const incidents = state.workspace.incidents;
  const filtered = incidents.incidents.filter(item => state.incidentFilter === 'all' || item.status === state.incidentFilter);
  if (!filtered.some(item => item.id === state.incidentId)) state.incidentId = filtered[0]?.id ?? null;
  const list = el('div', { id: 'incident-list' });
  const detail = el('section', { class: 'card card-body', id: 'incident-detail', 'aria-label': 'Selected incident' });
  $('#main').replaceChildren(heading('Workspace / Review', 'Incident inbox', 'Provider-reported removals and their review history.', 'inbox'),
    el('p', { class: 'section-caption', text: recorded ? `Recorded state · ${date(state.workspace.demo.incidentsRecordedAt ?? state.workspace.demo.recordedAt)} · Reviews are read-only.` : 'Resolution means the local review is complete; it does not assert liquidity recovery.' }),
    el('div', { class: 'section-heading' }, el('h2', { text: `${incidents.total} saved ${incidents.total === 1 ? 'incident' : 'incidents'}` }), el('span', { class: 'muted', text: incidents.omitted ? `${incidents.omitted} older records omitted` : 'No external alerts sent' })),
    el('div', { class: 'toolbar' }, el('select', { 'aria-label': 'Filter incident review status', onChange: event => { state.incidentFilter = event.target.value; renderIncidents(); } }, ...[['all', 'All review states'], ['open', 'Open'], ['needs_review', 'Needs review'], ['acknowledged', 'Acknowledged'], ['resolved', 'Resolved']].map(([value, text]) => el('option', { value, text })))),
    el('div', { class: 'incident-layout' }, list, detail), footer());
  $('.toolbar select').value = state.incidentFilter;
  if (!filtered.length) { list.append(empty('No incidents in this view', 'Removals appear after a bounded event investigation returns usable records. Unknown coverage never becomes a zero-event claim.')); detail.hidden = true; return; }
  for (const incident of filtered) list.append(el('button', { type: 'button', class: 'card incident-card', 'aria-pressed': String(incident.id === state.incidentId), onClick: () => { state.incidentId = incident.id; renderIncidents(); $('#incident-detail').scrollIntoView({ block: 'nearest' }); } },
    el('div', { class: 'coverage' }, incidentStatus(incident), incident.historicalAtFirstObservation ? pill('Historical record', 'neutral') : null, pill(incident.mode === 'replay' ? 'Recorded API source' : incident.mode === 'live' ? 'Live API source' : human(incident.mode))),
    el('h3', { text: 'Provider-reported removal' }), el('span', { class: 'mono', text: `Pool ${short(incident.poolAddress)}` }), el('p', {}, 'Occurred ', timestamp(incident.occurredAt))));
  const incident = filtered.find(item => item.id === state.incidentId);
  detail.append(el('div', { class: 'coverage' }, incidentStatus(incident), pill(`Revision ${incident.revision}`)), el('h2', { text: 'Removal record details' }),
    el('dl', { class: 'detail-fields' }, ...[
      ['Occurred', date(incident.occurredAt)], ['First retrieved', date(incident.firstSeenAt)], ['Last retrieved', date(incident.lastSeenAt)], ['Pool address', incident.poolAddress], ['Investigated mint', incident.mint], ['Transaction reference', incident.txHash],
    ].map(([key, value]) => el('div', {}, el('dt', { text: key }), el('dd', { class: key.includes('address') || key.includes('mint') || key.includes('reference') ? 'mono' : '', text: value })))),
    external('View transaction reference on Solana Explorer', incident.transactionUrl),
    ...incident.events.map(event => el('div', { class: 'event-record' }, el('p', {}, el('strong', { text: 'Reported combined value: ' }), currency(event.combinedUsd)), el('p', { class: 'muted', text: 'Combined value covers both token sides. It is not a net pool-change calculation.' }),
      el('p', { class: 'mono', text: `Base ${event.baseAmount ?? 'Unknown'} · Quote ${event.quoteAmount ?? 'Unknown'}` }))),
    el('p', { class: 'small muted', text: incident.limitation }),
    ...(incident.reviewNote ? [el('div', { class: 'event-record' }, el('strong', { class: 'small', text: 'Latest review note' }), el('p', { text: incident.reviewNote }), timestamp(incident.reviewedAt))] : []),
    el('div', { class: 'examples' }, recorded ? null : button('Record review', () => reviewDialog(incident), 'primary', 'check'), ...incident.investigations.slice(0, 2).map(id => el('a', { class: 'btn', href: `#case/${id}`, text: 'Open investigation' }))));
}
function reviewDialog(incident) {
  const dialog = el('dialog');
  const form = el('form', { noValidate: '' });
  const note = el('textarea', { id: 'review-note', maxLength: '1600', required: true, 'aria-describedby': 'review-error', placeholder: 'Explain what you reviewed and why this state is appropriate.' });
  const status = el('select', { id: 'review-state' }, el('option', { value: 'acknowledged', text: 'Acknowledged — review in progress' }), el('option', { value: 'resolved', text: 'Resolved — local review complete' }));
  const error = el('p', { class: 'field-error', id: 'review-error', role: 'alert' });
  const save = el('button', { class: 'btn primary', type: 'submit', text: 'Save review' });
  form.append(el('div', { class: 'field' }, el('label', { for: 'review-state', text: 'Review state' }), status), el('div', { class: 'field' }, el('label', { for: 'review-note', text: 'Review note' }), note, error), el('div', { class: 'dialog-actions' }, button('Cancel', () => dialog.close()), save));
  dialog.append(el('div', { class: 'dialog-heading' }, el('h2', { text: 'Record your review' }), el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close review', onClick: () => dialog.close() }, icon('close'))), el('p', { text: 'This updates the local review ledger. Resolving a review does not assert that pool liquidity recovered.' }), form);
  form.addEventListener('submit', async event => {
    event.preventDefault(); error.textContent = '';
    if (note.value.trim().length < 15) { error.textContent = 'Add a clear review note with at least 15 characters.'; note.setAttribute('aria-invalid', 'true'); note.focus(); return; }
    save.disabled = true;
    try { await api(`/api/incidents/${incident.id}/review`, { status: status.value, expectedRevision: incident.revision, note: note.value.trim() }); dialog.close(); await refresh(); toast('Local review saved.'); }
    catch (err) { error.textContent = err.message; note.focus(); }
    finally { save.disabled = false; }
  });
  dialog.addEventListener('close', () => dialog.remove()); document.body.append(dialog); dialog.showModal(); status.focus();
}
function renderConnection() {
  const details = (title, ...children) => el('details', { class: 'settings-section' }, el('summary', { text: title }), ...children);
  const access = state.workspace.access;
  $('#main').replaceChildren(...[heading('Workspace / Settings', 'Settings & help', 'Data access and research workspace.', 'settings'),
    el('div', { class: 'settings-grid' }, el('section', { class: 'card card-body' }, el('div', { class: 'section-heading' }, el('h2', { text: 'Data connection' }), pill(hosted ? 'Keyless live lookup' : recorded ? 'Recorded examples' : 'Local workspace', hosted || !recorded ? 'green' : 'neutral')),
      el('dl', { class: 'detail-fields' }, ...[['Network', 'Solana mainnet'], ['Provider', 'CoinGecko'], ['Token explorer', hosted || !recorded ? 'Live snapshots · cached up to 2 minutes' : 'Available on the published site'], ['AI investigations', recorded ? 'Recorded examples; new runs use your local AI client' : 'Existing host client · connection unverified']].map(([key, value]) => el('div', {}, el('dt', { text: key }), el('dd', { text: value })))),
      el('p', { class: 'small muted', text: 'No wallet or deposit required. Public lookups use a server-side proxy; any configured API keys stay on the server.' })),
      el('section', { class: 'card card-body' }, el('h2', { text: 'Local agent' }), el('p', { class: 'field-help', text: 'Your existing Codex or compatible client chooses follow-ups and writes cited conclusions.' }),
        details('Run the workspace', el('p', { text: 'From the project repository, with Node.js 24 or newer:' }), el('pre', {}, el('code', { text: 'npm run doctor\nnpm run dev' })), el('p', { class: 'small muted', text: 'Create an investigation, copy its case prompt, and paste it into the Codex chat working in the project.' })),
        details('Connect MCP tools', el('pre', {}, el('code', { text: 'codex mcp add mintlens -- node "$PWD/scripts/mcp.mjs"' })), el('p', { class: 'small muted', text: 'Reconnect your client and verify the tools appear. Registration alone does not verify activation.' })),
        details('Limits & event access', el('p', { text: 'Six provider reads and fifteen active minutes per AI investigation. Authenticated event reads cover verified PumpSwap and Meteora DAMM v2 pools. Private keys stay on your local server.' }), !recorded ? el('p', { class: 'small muted', text: `Local agent backend: ${human(access.backend)}.` }) : null))),
    recorded && state.workspace.demo.videoUrl ? el('a', { class: 'btn video-link', href: state.workspace.demo.videoUrl }, icon('file', 18), 'Watch recorded agent walkthrough (2:32)') : null, footer()].filter(Boolean));
}
async function route() {
  const guide = $('#workspace-guide'); if (guide) guide.open = false;
  const request = ++pageRequest;
  const hash = location.hash.slice(1);
  if (hash === 'main') { $('#main').focus(); return; }
  const routeName = hash.split('?')[0];
  state.route = /^(explorer|investigations|incidents|connection|case\/[0-9a-f-]{36})$/.test(routeName) ? routeName : (hosted ? 'explorer' : 'investigations');
  updateCounts();
  if (state.route !== 'explorer') explorer.stopLive();
  if (state.route === 'explorer') { await explorer.open($('#main'), routeName === 'explorer' ? '#' + hash : '#explorer'); return; }
  if (state.route === 'incidents') { renderIncidents(); return; }
  if (state.route === 'connection') { renderConnection(); return; }
  if (state.route === 'investigations') { renderHome(); return; }
  state.tab = 'evidence';
  $('#main').replaceChildren(heading('Saved investigation', 'Opening the case…', 'Reading saved evidence from your local workspace.'));
  try {
    const run = await api(`/api/investigations/${state.route.slice(5)}`);
    if (request === pageRequest) { state.tab = run.status === 'completed' ? 'memo' : 'evidence'; renderCase(run); }
  } catch (error) { if (request === pageRequest) $('#main').replaceChildren(notice('Could not open this case', error.message, 'error'), el('a', { href: '#investigations', class: 'btn', text: recorded ? 'All Case studies' : 'All investigations' }), footer()); }
}
async function refresh(manual = false) {
  if (document.hidden && !manual) return;
  try {
    const data = await api('/api/workspace'); state.csrfToken = data.csrfToken;
    const previous = JSON.stringify(state.workspace); state.workspace = data;
    $('#connection-error').hidden = true; updateCounts(); $('#synced').textContent = ''; 
    if (state.route === 'investigations' && previous !== JSON.stringify(data)) renderCaseList();
    else if (state.route === 'incidents' && previous !== JSON.stringify(data) && !$('dialog[open]')) renderIncidents();
    else if (state.route.startsWith('case/')) {
      const selected = state.route;
      const run = await api(`/api/investigations/${selected.slice(5)}`);
      if (state.route === selected && JSON.stringify(state.run) !== JSON.stringify(run)) { if (run.status === 'completed' && state.run?.status !== 'completed') state.tab = 'memo'; renderCase(run); }
    }
    if (manual) toast(recorded ? 'Saved examples refreshed.' : 'Saved investigations refreshed.');
  } catch (error) { $('#connection-error').hidden = false; $('#connection-error').replaceChildren(notice('Local workspace is unavailable', `${error.message} Start npm run dev in the project directory, then refresh.`, 'error')); }
}
async function boot() {
  try {
    state.workspace = await api('/api/workspace'); state.csrfToken = state.workspace.csrfToken; shell(); window.addEventListener('hashchange', route); await route();
    if (!recorded) { setInterval(() => refresh(), 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); }); }
  } catch (error) { $('#app').replaceChildren(el('main', { class: 'boot', id: 'main' }, notice('The local workspace could not open', error.message, 'error'), button('Try again', boot, 'primary'))); }
}
boot();
document.addEventListener('pointerdown', event => {
  const guide = $('#workspace-guide');
  if (guide?.open && !guide.contains(event.target)) guide.open = false;
});
document.addEventListener('focusin', event => {
  const guide = $('#workspace-guide');
  if (guide?.open && !guide.contains(event.target)) guide.open = false;
});
