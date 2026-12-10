import { mintAddress, sha256 } from '../worker/core.mjs';
import { transactionSignature } from './liquidity-events.mjs';

export const MIGRATION_STREAM = 'wss://pumpportal.fun/api/data';

// A finite observation session, never a trade subscription or an unattended watcher.
export function captureMigrations({ address, durationMs = 10000, WebSocketClass = WebSocket, now = Date.now } = {}) {
  mintAddress(address);
  if (!Number.isInteger(durationMs) || durationMs < 1 || durationMs > 15000) throw new Error('Invalid migration observation duration.');
  return new Promise(resolve => {
    const startedAt = new Date(now()).toISOString(); let acknowledgedAt = null; let receivedFrames = 0; let invalidFrames = 0; let bytes = 0; let done = false;
    const records = []; let socket;
    const finish = reason => {
      if (done) return; done = true; clearTimeout(timer);
      try { socket?.close(); } catch { /* retain the captured observation */ }
      resolve({ payload: { address, startedAt, endedAt: new Date(now()).toISOString(), acknowledgedAt, reason, receivedFrames, invalidFrames, records },
        capturedAt: new Date(now()).toISOString(), source: { name: 'PumpPortal bounded migration stream', provider: 'pumpportal', endpoint: MIGRATION_STREAM,
          url: 'https://pumpportal.fun/data-api/real-time/' } });
    };
    const timer = setTimeout(() => finish('window_ended'), durationMs);
    try { socket = new WebSocketClass(MIGRATION_STREAM); } catch { finish('connection_error'); return; }
    socket.addEventListener('open', () => { if (!done) { try { socket.send(JSON.stringify({ method: 'subscribeMigration' })); } catch { finish('connection_error'); } } });
    socket.addEventListener('message', event => {
      if (done) return;
      const text = typeof event.data === 'string' ? event.data : ''; const length = new TextEncoder().encode(text).byteLength; bytes += length; receivedFrames++;
      if (receivedFrames > 250 || bytes > 512 * 1024 || length > 32768) { finish('response_limit'); return; }
      let item; try { item = JSON.parse(text); } catch { invalidFrames++; return; }
      if (item?.message === "Subscribed to 'migration' events.") { acknowledgedAt = new Date(now()).toISOString(); return; }
      if (item?.errors || item?.error) { finish('provider_error'); return; }
      // Discard other mints rather than persisting the global feed.
      if (item?.mint === address) records.push({ observedAt: new Date(now()).toISOString(), payload: item });
    });
    socket.addEventListener('error', () => finish('connection_error'));
    socket.addEventListener('close', () => finish('connection_closed'));
  });
}

export async function normalizeMigrationCapture(address, response, sourceId) {
  mintAddress(address);
  const p = response.payload;
  if (!p || p.address !== address || !Array.isArray(p.records) || p.records.length > 250 || !Number.isFinite(Date.parse(p.startedAt)) || !Number.isFinite(Date.parse(p.endedAt)) || Date.parse(p.endedAt) < Date.parse(p.startedAt)
    || p.acknowledgedAt && (!Number.isFinite(Date.parse(p.acknowledgedAt)) || Date.parse(p.acknowledgedAt) < Date.parse(p.startedAt) || Date.parse(p.acknowledgedAt) > Date.parse(p.endedAt))) throw new Error('Invalid migration capture identity or window.');
  const records = []; const seen = new Set(); let invalidRecords = p.invalidFrames ?? 0;
  for (const record of p.records) {
    const raw = record.payload;
    if (!p.acknowledgedAt || raw?.mint !== address || !transactionSignature(raw?.signature) || raw.txType !== undefined && !['migration', 'migrate'].includes(raw.txType)
      || !Number.isFinite(Date.parse(record.observedAt)) || Date.parse(record.observedAt) < Date.parse(p.acknowledgedAt) || Date.parse(record.observedAt) > Date.parse(p.endedAt)) { invalidRecords++; continue; }
    if (seen.has(raw.signature)) continue; seen.add(raw.signature);
    let destinationPool = null;
    try { if (raw.poolAddress) destinationPool = mintAddress(raw.poolAddress); } catch { invalidRecords++; continue; }
    records.push({ id: raw.signature, mint: address, signature: raw.signature, observedAt: record.observedAt, destinationPool,
      transactionUrl: `https://explorer.solana.com/tx/${raw.signature}` });
  }
  return { status: p.acknowledgedAt ? p.reason === 'window_ended' && invalidRecords === 0 ? 'available' : 'partial' : 'unavailable',
    source: { id: sourceId, ...response.source, capturedAt: response.capturedAt, sha256: await sha256(p) }, records,
    window: { since: p.acknowledgedAt ?? p.startedAt, until: p.endedAt }, acknowledgedAt: p.acknowledgedAt, receivedFrames: p.receivedFrames, invalidRecords, stopReason: p.reason,
    scope: 'Only matching provider reports received during this finite session. Observation time is not chain event time. No reports cannot rule out an earlier migration, a disconnected interval or missing provider coverage.' };
}
