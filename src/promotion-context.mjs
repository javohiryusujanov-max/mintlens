import { mintAddress, sha256 } from '../worker/core.mjs';

export async function normalizePromotions(address, response, sourceId) {
  mintAddress(address);
  const rows = Array.isArray(response.payload) ? response.payload : response.payload?.orders;
  if (!Array.isArray(rows) || rows.length > 1000) throw new Error('The promotion report schema is unavailable.');
  const orders = []; let invalidRecords = 0;
  for (const row of rows) {
    if (!row || typeof row.type !== 'string' || row.type.length < 1 || row.type.length > 100
      || row.status !== undefined && !['processing', 'cancelled', 'on-hold', 'approved', 'rejected'].includes(row.status)
      || row.chainId !== undefined && row.chainId !== 'solana' || row.tokenAddress !== undefined && row.tokenAddress !== address) { invalidRecords++; continue; }
    orders.push({ type: row.type, status: row.status ?? null, paymentTimestampRaw: Number.isSafeInteger(row.paymentTimestamp) && row.paymentTimestamp > 0 ? row.paymentTimestamp : null });
  }
  return { status: invalidRecords ? 'partial' : 'available', address, orders, invalidRecords,
    source: { id: sourceId, ...response.source, capturedAt: response.capturedAt, sha256: await sha256(response.payload) },
    scope: 'Provider order records are promotion context, not proof of payer identity, deception, active advertising or fraud. An empty response cannot establish an organic launch. Payment timestamps are retained as reported; units are not inferred.' };
}
