import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CoinGeckoClient, compareReports, mintAddress, poolObservation, research, sha256 } from '../worker/core.mjs';
import { atomicJson, readBaseline, saveResearch } from './store.mjs';
import { evidenceRegistry, FINDINGS, investigationMarkdown, limitations } from './investigation-evidence.mjs';
import { EVENT_VENUES, liquidityWindow, normalizeLiquidityEvents, transactionSignature } from './liquidity-events.mjs';
import { createIncidentStore } from './incidents.mjs';
import { withFileLock } from './file-lock.mjs';
import { verifyTransaction } from './solana-verification.mjs';
import { normalizeMigrationCapture } from './migration-observer.mjs';
import { normalizePromotions } from './promotion-context.mjs';

export const INVESTIGATION_POLICY = Object.freeze({ maxProviderReads: 6, maxDurationMs: 15 * 60 * 1000 });
const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const validId = id => {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new Error('Invalid investigation ID.');
  return id;
};
const text = (value, name, minimum = 15) => {
  if (typeof value !== 'string' || value.trim().length < minimum || value.length > 1600 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error(`${name} must contain ${minimum}–1600 readable characters.`);
  return value.trim();
};

export function createInvestigator({ root = projectRoot, researcher = research,
  inspector = (address, pool) => new CoinGeckoClient().inspectPool(address, pool),
  now = Date.now, policy = INVESTIGATION_POLICY, mode = 'live', access = { backend: 'keyless_mcp' },
  eventsPage = null, transactionReader = null, migrationObserver = null, promotionReader = null,
  incidentStore = createIncidentStore({ root, mode, now }) } = {}) {
  if (!['live', 'synthetic', 'replay'].includes(mode)) throw new Error('Invalid evidence mode.');
  if (!Number.isInteger(policy.maxProviderReads) || policy.maxProviderReads < 3 || policy.maxProviderReads > 12 || !Number.isFinite(policy.maxDurationMs) || policy.maxDurationMs < 1000 || policy.maxDurationMs > 3600000) throw new Error('Invalid investigation limits.');
  const path = id => join(root, '.local', 'investigations', `${validId(id)}.json`);
  const load = async id => {
    let state;
    try { state = JSON.parse(await readFile(path(id), 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') throw new Error('Investigation not found.'); throw new Error('Investigation state is unreadable; preserve the file before repair.'); }
    if (state.id !== id || state.version !== 1) throw new Error('Investigation state identity/version mismatch.');
    if (state.mode !== mode) throw new Error('Saved evidence mode does not match this runtime; do not mix live and synthetic investigations.');
    return state;
  };
  const persist = state => atomicJson(path(state.id), state);
  const stopReasons = state => [
    ...(now() >= Date.parse(state.expiresAt) ? ['time_limit'] : []),
    ...(state.providerReads >= state.policy.maxProviderReads ? ['call_limit'] : []),
    ...(!state.report?.facts.poolsAvailable || state.report.facts.poolCount === 0 ? ['no_pool_evidence'] : []),
  ];
  const view = state => ({ id: state.id, status: state.status, address: state.address, goal: state.goal, mode: state.mode,
    startedAt: state.startedAt, expiresAt: state.expiresAt, providerReads: state.providerReads, maxProviderReads: state.policy.maxProviderReads,
    stopReasons: stopReasons(state), pools: state.report?.facts.pools ?? [], comparison: state.comparison,
    access: state.access, baselineCapturedAt: state.previous?.completedAt ?? null, initialError: state.initialError ?? null, baselineWarning: state.baselineWarning ?? null,
    ...evidenceRegistry(state), limitations: limitations(state),
    followups: state.followups.map(({ observation, ...entry }) => entry), decisions: state.decisions, result: state.result ?? null,
    eventQueries: (state.eventQueries ?? []).map(({ pages, ...query }) => ({ ...query,
      ...(query.report ? { report: { ...query.report, events: query.report.events.slice(0, 10), omittedEvents: Math.max(0, query.report.events.length - 10) } } : {}) })),
    transactionChecks: (state.transactionChecks ?? []).map(({ response, ...entry }) => entry),
    migrationObservations: (state.migrationObservations ?? []).map(({ response, ...entry }) => entry),
    promotionChecks: (state.promotionChecks ?? []).map(({ response, ...entry }) => entry),
    allowedFindings: Object.keys(FINDINGS),
    nextAction: state.status === 'completed' ? 'Read the saved memo.' : 'The host AI chooses a useful pool follow-up with a reason, or finishes with supported fact IDs and an honest finding. Stop querying when stopReasons is nonempty.',
  });

  const locked = (id, action) => withFileLock(path(id), async () => action(await load(id)));
  const canQuery = state => {
    if (state.status !== 'active') throw new Error('Investigation is already completed.');
    if (stopReasons(state).length) throw new Error(`Stop querying: ${stopReasons(state).join(', ')}. Finish with the available evidence.`);
  };
  const supplemental = async (state, entries, entry, action, normalize) => {
    canQuery(state); entries.push(entry); state.providerReads++;
    state.decisions.push({ kind: entry.kind, rationale: entry.rationale, at: entry.at });
    await persist(state); // Reserve before any I/O, including failed or interrupted sessions.
    try { entry.response = await action(); entry.report = await normalize(entry.response); entry.status = entry.report.status; }
    catch { entry.status = 'unavailable'; entry.error = 'This source supplied no usable checked evidence. The attempt remains charged.'; }
    await persist(state); return view(state);
  };

  return {
    async list({ limit = 50 } = {}) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('Invalid investigation limit.');
      let files;
      try { files = await readdir(join(root, '.local', 'investigations')); }
      catch (error) { if (error.code === 'ENOENT') return { mode, investigations: [], omitted: 0, unreadable: 0 }; throw error; }
      const investigations = []; let unreadable = 0;
      for (const file of files.filter(name => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.json$/.test(name))) {
        try {
          const state = JSON.parse(await readFile(join(root, '.local', 'investigations', file), 'utf8'));
          if (state.mode !== mode) continue;
          if (state.version !== 1 || state.id !== file.slice(0, -5)) throw new Error('Invalid saved investigation');
          investigations.push({ id: state.id, address: state.address, goal: state.goal, mode, status: state.status,
            createdAt: state.startedAt, expiresAt: state.expiresAt, providerReads: state.providerReads,
            maxProviderReads: state.policy.maxProviderReads, finding: state.result?.finding ?? null });
        } catch { unreadable++; }
      }
      investigations.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { mode, investigations: investigations.slice(0, limit), omitted: Math.max(0, investigations.length - limit), unreadable };
    },
    async start({ address, goal, id = randomUUID() }) {
      mintAddress(address); goal = text(goal, 'Question');
      validId(id);
      const timestamp = now();
      const state = { version: 1, id, status: 'active', address, goal, mode,
        startedAt: new Date(timestamp).toISOString(), expiresAt: new Date(timestamp + policy.maxDurationMs).toISOString(),
        policy: { ...policy }, access: { ...access }, providerReads: 3, report: null, previous: null, comparison: null, followups: [], eventQueries: [], transactionChecks: [], migrationObservations: [], promotionChecks: [],
        decisions: [{ kind: 'goal', rationale: goal, at: new Date(timestamp).toISOString() }] };
      return withFileLock(path(id), async () => {
        // Queue requests reuse their UUID. A restart must not repeat the initial reads.
        try {
          await readFile(path(id), 'utf8');
          const existing = await load(id);
          if (existing.address !== address || existing.goal !== goal) throw new Error('Investigation ID already belongs to a different question.');
          return view(existing);
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
        const current = state; await persist(current);
        try { current.previous = await readBaseline(root, address); }
        catch { current.baselineWarning = 'The earlier baseline could not be read; only current observations are available.'; }
        try {
          current.report = await researcher(address);
          if (current.report.mode !== mode || current.report.facts.address !== address) throw new Error('Research mode or mint mismatch.');
        } catch (error) {
          current.report = null; current.comparison = null; current.previous = null;
          current.initialError = 'Initial research did not produce usable matching evidence.';
        }
        if (current.report) {
          if (current.previous?.mode === mode) {
            try { current.comparison = compareReports(current.previous, current.report); }
            catch { current.previous = null; current.baselineWarning = 'The earlier baseline was incompatible; no change conclusion is available.'; }
          } else current.previous = null;
          try { await saveResearch(root, current.report); }
          catch { current.baselineWarning = 'Current evidence is saved in this investigation, but the shared baseline could not be updated.'; }
        }
        await persist(current); return view(current);
      });
    },
    async get({ id }) { return view(await load(validId(id))); },
    async follow({ id, poolAddress, rationale }) {
      validId(id); mintAddress(poolAddress); rationale = text(rationale, 'Follow-up reason');
      return locked(id, async state => {
        if (state.status !== 'active') throw new Error('Investigation is already completed.');
        if (state.followups.some(item => item.poolAddress === poolAddress)) return view(state);
        if (stopReasons(state).length) throw new Error(`Stop querying: ${stopReasons(state).join(', ')}. Finish with the available evidence.`);
        if (!state.report.facts.pools.some(pool => pool.address === poolAddress)) throw new Error('Follow-ups must use a pool from this investigation\'s evidence.');
        const entry = { sourceId: `F${state.followups.length + 1}`, poolAddress, rationale, status: 'pending', at: new Date(now()).toISOString() };
        state.providerReads += 1; state.followups.push(entry);
        state.decisions.push({ kind: 'pool follow-up', rationale, poolAddress, at: entry.at });
        // Reserve the call before I/O. A crash must not reset its cost or repeat it silently.
        await persist(state);
        try {
          const result = await inspector(state.address, poolAddress);
          entry.observation = poolObservation(state.address, poolAddress, result.payload, result.capturedAt);
          entry.sha256 = await sha256(result.payload); entry.status = 'available';
        } catch { entry.status = 'unavailable'; entry.error = 'The pool follow-up failed or its identity could not be verified.'; }
        await persist(state); return view(state);
      });
    },
    async events({ id, poolAddress, rationale, since, until, maxPages = 2 }) {
      validId(id); mintAddress(poolAddress); rationale = text(rationale, 'Event-check reason');
      if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 2 || (!!since !== !!until)) throw new Error('Provide both event-window dates and a page limit of one or two.');
      return locked(id, async state => {
        if (state.status !== 'active') throw new Error('Investigation is already completed.');
        const follow = state.followups.find(item => item.poolAddress === poolAddress && item.status === 'available');
        if (!follow) throw new Error('Verify this pool with a successful follow-up before querying its events.');
        const end = until ?? state.report.completedAt;
        const start = since ?? state.previous?.completedAt ?? new Date(Date.parse(end) - 86400000).toISOString();
        const window = liquidityWindow(start, end);
        if (Date.parse(window.until) > now() + 30000) throw new Error('The event window cannot end in the future.');
        state.eventQueries ??= [];
        if (state.eventQueries.some(query => query.poolAddress === poolAddress && query.window.since === window.since && query.window.until === window.until)) return view(state);
        const query = { id: `L${state.eventQueries.length + 1}`, poolAddress, window, historical: Date.parse(window.until) < Date.parse(state.startedAt) - 86400000, rationale, status: 'pending', pages: [] };
        state.eventQueries.push(query); state.decisions.push({ kind: 'liquidity-event check', rationale, poolAddress, at: new Date(now()).toISOString() });
        if (!EVENT_VENUES.has(follow.observation.facts.dex)) query.status = 'unsupported_venue';
        else if (!eventsPage || !state.access.liquidityEventsConfigured) query.status = 'unsupported_access';
        if (query.status !== 'pending') { await persist(state); return view(state); }
        let cursor; let complete = false; let failure = null; const cursors = new Set();
        for (let index = 0; index < maxPages; index++) {
          if (stopReasons(state).length) { failure = stopReasons(state).join(', '); break; }
          state.providerReads++; await persist(state);
          try {
            const payload = await eventsPage(poolAddress, { ...(cursor === undefined ? {} : { cursor }), perPage: 50 });
            if (!Array.isArray(payload?.data)) throw new Error('Malformed event page');
            query.pages.push({ sourceId: `${query.id}P${index + 1}`, capturedAt: new Date(now()).toISOString(), payload });
            await persist(state);
            if (!Object.hasOwn(payload.meta ?? {}, 'next_cursor') || (payload.meta.next_cursor !== null && typeof payload.meta.next_cursor !== 'string')) { failure = 'invalid_pagination'; break; }
            cursor = payload.meta.next_cursor;
            if (cursor === null) { complete = true; break; }
            if (cursors.has(cursor)) { failure = 'cursor_cycle'; break; }
            cursors.add(cursor);
          } catch (error) { failure = error.status === 400 ? 'cursor_or_venue_error' : error.status === 403 || error.status === 401 ? 'access_denied' : 'request_failed'; break; }
        }
        if (!query.pages.length) { query.status = 'unavailable'; query.failure = failure ?? 'no_pages'; }
        else {
          try {
            query.report = await normalizeLiquidityEvents({ observation: follow.observation, pages: query.pages, window, paginationComplete: complete, failure: failure ?? (complete ? null : 'page_limit') });
            query.status = query.report.status;
            try { query.incidents = await incidentStore.ingest(query.report, state.id); }
            catch { query.incidents = { warning: 'Event evidence is retained, but the incident ledger could not be updated.' }; }
          } catch { query.status = 'unavailable'; query.failure = 'invalid_event_evidence'; }
        }
        await persist(state); return view(state);
      });
    },
    async listIncidents({ limit = 20, status } = {}) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (status !== undefined && !['open', 'acknowledged', 'resolved', 'needs_review'].includes(status))) throw new Error('Invalid incident filter or limit.');
      const all = (await incidentStore.list()).filter(item => !status || item.status === status).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
      return { mode, total: all.length, incidents: all.slice(0, limit), omitted: Math.max(0, all.length - limit) };
    },
    async verifyReference({ id, sourceId, recordId, rationale }) {
      validId(id); rationale = text(rationale, 'Transaction-check reason');
      if (typeof sourceId !== 'string' || !/^[FLM][1-9][0-9]{0,2}$/.test(sourceId) || typeof recordId !== 'string' || !recordId.length || recordId.length > 320) throw new Error('Select an existing checked pool, liquidity or migration source.');
      return locked(id, async state => {
        state.transactionChecks ??= [];
        if (state.transactionChecks.some(entry => entry.referenceSourceId === sourceId && entry.recordId === recordId)) return view(state);
        let reference;
        const query = (state.eventQueries ?? []).find(query => query.id === sourceId);
        const event = query?.report?.events.find(event => event.id === recordId && (event.kind === 'remove' || event.kind === 'add' && query.report.dex === 'pumpswap'));
        if (event) {
          const raw = query.pages?.flatMap(page => page.payload.data).find(item => item.id === recordId)?.attributes;
          reference = { kind: event.kind === 'add' ? 'migration' : 'removal', signature: event.txHash, mint: state.address, poolAddress: event.poolAddress,
            dex: query.report.dex, baseToken: event.baseToken, quoteToken: event.quoteToken, timestamp: event.timestamp,
            ...(event.slot !== undefined || raw?.block_number !== undefined ? { slot: event.slot ?? raw.block_number } : {}) };
        } else if (sourceId.startsWith('F')) {
          const pool = state.followups.find(item => item.sourceId === sourceId && item.status === 'available');
          if (!pool || pool.observation.facts.dex !== 'pumpswap' || !transactionSignature(recordId)) throw new Error('A submitted migration signature requires a checked PumpSwap pool and valid 64-byte base58 signature.');
          reference = { kind: 'migration', signature: recordId, mint: state.address, poolAddress: pool.poolAddress };
        } else {
          const capture = (state.migrationObservations ?? []).find(entry => entry.id === sourceId);
          const record = capture?.report?.records.find(record => record.id === recordId);
          if (record) reference = { kind: 'migration', signature: record.signature, mint: state.address, ...(record.destinationPool ? { poolAddress: record.destinationPool } : {}) };
        }
        if (!reference) throw new Error('The selected record is not available in this investigation.');
        if (!transactionReader) throw new Error('Transaction RPC is not configured in this runtime.');
        const entry = { id: `R${state.transactionChecks.length + 1}`, kind: 'transaction verification', referenceSourceId: sourceId, recordId, signature: reference.signature,
          rationale, referenceProvenance: sourceId.startsWith('F') ? 'submitted_signature_for_checked_pool' : 'saved_provider_record', status: 'pending', at: new Date(now()).toISOString() };
        return supplemental(state, state.transactionChecks, entry, () => transactionReader(reference.signature),
          response => verifyTransaction({ reference, response, sourceId: entry.id }));
      });
    },
    async observeMigrations({ id, rationale, seconds = 10 }) {
      validId(id); rationale = text(rationale, 'Migration observation reason');
      if (!Number.isInteger(seconds) || seconds < 3 || seconds > 15) throw new Error('Observe migrations for 3 to 15 seconds.');
      return locked(id, async state => {
        state.migrationObservations ??= [];
        if (state.migrationObservations.length) return view(state);
        if (!migrationObserver) throw new Error('The migration stream is not configured in this runtime.');
        canQuery(state);
        const durationMs = Math.min(seconds * 1000, Date.parse(state.expiresAt) - now());
        if (durationMs < 3000) throw new Error('Not enough investigation time remains for a migration observation.');
        const entry = { id: 'M1', kind: 'bounded migration observation', rationale, requestedSeconds: seconds, status: 'pending', at: new Date(now()).toISOString() };
        return supplemental(state, state.migrationObservations, entry,
          () => withFileLock(join(root, '.local', 'migration-stream'), () => migrationObserver({ address: state.address, durationMs })),
          response => normalizeMigrationCapture(state.address, response, entry.id));
      });
    },
    async promotions({ id, rationale }) {
      validId(id); rationale = text(rationale, 'Promotion-context reason');
      return locked(id, async state => {
        state.promotionChecks ??= [];
        if (state.promotionChecks.length) return view(state);
        if (!promotionReader) throw new Error('Promotion context is not configured in this runtime.');
        const entry = { id: 'D1', kind: 'promotion-context check', rationale, status: 'pending', at: new Date(now()).toISOString() };
        return supplemental(state, state.promotionChecks, entry, () => promotionReader(state.address),
          response => normalizePromotions(state.address, response, entry.id));
      });
    },
    async reviewIncident(args) { return incidentStore.update(args); },
    async finish({ id, finding, factIds, rationale }) {
      validId(id); rationale = text(rationale, 'Conclusion reason');
      if (!Object.hasOwn(FINDINGS, finding)) throw new Error('Unknown finding. Withdrawal confirmation is not supported by this workflow.');
      if (!Array.isArray(factIds) || factIds.length > 20 || factIds.some(id => typeof id !== 'string') || new Set(factIds).size !== factIds.length) throw new Error('Select at most 20 distinct fact IDs.');
      return locked(id, async state => {
        if (state.status === 'completed') return view(state);
        const registry = evidenceRegistry(state);
        if (factIds.some(id => !registry.facts.some(fact => fact.id === id))) throw new Error('A selected fact is unavailable or has no source.');
        if (finding !== 'insufficient_evidence' && factIds.length === 0) throw new Error('A substantive finding needs checked observations.');
        if (finding === 'snapshot_reviewed' && (!state.followups.some(item => item.status === 'available') || !factIds.some(id => /^F\d+\./.test(id)))) throw new Error('Review at least one pool successfully and select its follow-up fact before closing a checked snapshot.');
        if (finding === 'sample_changed' && (!state.comparison?.sample.compositionChanged || !factIds.some(id => ['comparison.added_pool_count', 'comparison.removed_pool_count'].includes(id)))) throw new Error('A sample-change finding needs observed membership changes and their checked facts.');
        if (finding === 'same_pool_change_observed' && (!state.comparison?.sample.matchedLiquidityUsd?.absolute || !factIds.some(id => ['comparison.matched_liquidity_change_pct', 'comparison.matched_liquidity_change_usd'].includes(id)))) throw new Error('A change finding needs a nonzero like-for-like change and its checked fact.');
        if (finding === 'removal_events_observed' && !(state.eventQueries ?? []).some(query => query.report?.summary.removals > 0 && factIds.includes(`${query.id}.removal_count`))) throw new Error('A removal-event finding needs a verified in-window event and its checked count.');
        for (const [name, kind] of [['withdraw_instruction_observed', 'removal'], ['migration_instruction_observed', 'migration']]) {
          if (finding === name && !(state.transactionChecks ?? []).some(entry => entry.report?.instructionVerified && entry.report.kind === kind && factIds.includes(`${entry.id}.matching_instruction_count`))) throw new Error('This finding needs a matching successful onchain instruction and its checked fact.');
        }
        state.closedAt = new Date(now()).toISOString(); state.status = 'completed';
        state.decisions.push({ kind: 'finish', rationale, at: state.closedAt });
        const memoPath = join(root, 'outputs', `investigation-${id}.md`);
        state.result = { finding, factIds, rationale, cause: 'unresolved', memoPath, stopReasons: stopReasons(state) };
        await mkdir(join(root, 'outputs'), { recursive: true });
        await writeFile(memoPath, investigationMarkdown(state));
        await persist(state); return view(state);
      });
    },
  };
}
