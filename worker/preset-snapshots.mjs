// Server-only genuine captures. Original capture times are never refreshed.
import captures from '../evidence/preset-snapshots.json' with { type: 'json' };
import { sha256, POLICY } from './core.mjs';
export async function readPresetSnapshot(address, poolAddress = null) {
  const entry = captures.find(row => row.address === address);
  if (!entry || entry.report?.facts.address !== address || entry.report.mode !== 'live' || entry.report.coverage.available !== 3 || !Number.isFinite(Date.parse(entry.report.completedAt))) return null;
  const expected = await sha256({ address, completedAt: entry.report.completedAt, hashes: entry.report.sources.map(s => s.sha256), policy: POLICY.id });
  if (expected !== entry.report.integrity) return null;
  if (poolAddress) return entry.report.facts.pools.some(p => p.address === poolAddress) && entry.history?.address === address && entry.history.poolAddress === poolAddress ? structuredClone(entry.history) : null;
  return structuredClone(entry.report);
}
