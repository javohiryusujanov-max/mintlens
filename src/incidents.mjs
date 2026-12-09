import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha256 } from '../worker/core.mjs';
import { atomicJson } from './store.mjs';
import { withFileLock } from './file-lock.mjs';

export function createIncidentStore({ root, mode = 'live', now = Date.now }) {
  if (!['live', 'synthetic', 'replay'].includes(mode)) throw new Error('Invalid incident evidence mode.');
  const path = join(root, '.local', `incidents-${mode}.json`);
  const read = async () => {
    try {
      const ledger = JSON.parse(await readFile(path, 'utf8'));
      if (ledger.version !== 1 || ledger.mode !== mode || !Array.isArray(ledger.incidents)) throw new Error('Invalid ledger');
      return ledger;
    } catch (error) { if (error.code === 'ENOENT') return { version: 1, mode, incidents: [] }; throw new Error('Incident ledger is unreadable; preserve it before repair.'); }
  };
  return {
    async ingest(query, investigationId) {
      return withFileLock(path, async () => {
        const ledger = await read(); const result = { created: [], updated: [], duplicates: 0, conflicts: 0 };
        const seenAt = new Date(now()).toISOString();
        for (const event of query.events.filter(event => event.kind === 'remove')) {
          const id = await sha256({ network: 'solana', pool: event.poolAddress, transaction: event.txHash });
          let incident = ledger.incidents.find(item => item.id === id);
          if (!incident) {
            incident = { id, mode, type: 'provider_reported_liquidity_removal', poolAddress: event.poolAddress, mint: event.mint,
              txHash: event.txHash, transactionUrl: event.transactionUrl, occurredAt: event.timestamp, firstSeenAt: seenAt, lastSeenAt: seenAt,
              historicalAtFirstObservation: now() - Date.parse(event.timestamp) > 86400000,
              status: 'open', revision: 1, events: [], watchedMints: [event.mint], investigations: [investigationId], conflicts: [],
              limitation: 'Provider-reported removal, not proof of fraud or an explanation of net liquidity change. Resolution records local review only.' };
            ledger.incidents.push(incident); result.created.push(id);
          }
          const previous = incident.events.find(item => item.id === event.id);
          if (previous) {
            if (previous.fingerprint === event.fingerprint) {
              result.duplicates++; incident.lastSeenAt = seenAt;
              incident.watchedMints ??= [incident.mint];
              if (!incident.watchedMints.includes(event.mint)) incident.watchedMints.push(event.mint);
              if (!incident.investigations.includes(investigationId)) incident.investigations.push(investigationId);
              continue;
            }
            if (!incident.conflicts.includes(event.fingerprint)) {
              incident.conflicts.push(event.fingerprint); incident.status = 'needs_review'; incident.revision++; result.conflicts++;
              if (!result.updated.includes(id)) result.updated.push(id);
            }
            continue;
          }
          incident.events.push(event); incident.lastSeenAt = seenAt;
          if (!incident.investigations.includes(investigationId)) incident.investigations.push(investigationId);
          if (!result.created.includes(id)) { incident.revision++; if (incident.status !== 'open') incident.status = 'needs_review'; if (!result.updated.includes(id)) result.updated.push(id); }
        }
        // Conflicting duplicate records are excluded from facts, but invalidate an older matching incident.
        for (const conflict of query.conflicts ?? []) for (const incident of ledger.incidents) {
          if (incident.poolAddress === query.poolAddress && incident.events.some(event => event.id === conflict.id) && !incident.conflicts.includes(conflict.fingerprint)) {
            incident.conflicts.push(conflict.fingerprint); incident.status = 'needs_review'; incident.revision++; result.conflicts++;
            if (!result.updated.includes(incident.id)) result.updated.push(incident.id);
          }
        }
        await atomicJson(path, ledger); return result;
      });
    },
    async list() { return (await read()).incidents; },
    async update({ id, status, expectedRevision, note }) {
      if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !['acknowledged', 'resolved'].includes(status) || !Number.isInteger(expectedRevision) || typeof note !== 'string' || note.trim().length < 15 || note.length > 1600) throw new Error('Provide an incident ID, review status, current revision and a clear review note.');
      return withFileLock(path, async () => {
        const ledger = await read(); const incident = ledger.incidents.find(item => item.id === id);
        if (!incident) throw new Error('Incident not found.');
        if (incident.revision !== expectedRevision) throw new Error('Incident changed; read the latest revision before updating.');
        if (incident.status === status) return incident;
        incident.status = status; incident.revision++; incident.reviewNote = note.trim(); incident.reviewedAt = new Date(now()).toISOString();
        await atomicJson(path, ledger); return incident;
      });
    },
  };
}
