// Server-only historical evidence. This file is not in the browser asset graph.
import captured from '../evidence/capabilities/migration-finalized-rpc-receipt.json' with { type: 'json' };
import { mintAddress, sha256 } from './core.mjs';
import { transactionSignature } from '../src/liquidity-events.mjs';
import { verifyTransaction } from '../src/solana-verification.mjs';

const ENDPOINTS = ['https://solana-rpc.publicnode.com','https://api.mainnet-beta.solana.com'];
export async function verifyMigrationReceipt(receipt, address, signature, now = Date.now()) {
  try {
    mintAddress(address);
    if (!transactionSignature(signature) || receipt?.schemaVersion !== 1 || receipt.kind !== 'finalized_migration_rpc_receipt' || receipt.commitment !== 'finalized' || receipt.mint !== address || receipt.signature !== signature) return null;
    mintAddress(receipt.destinationPool);
    const time = Date.parse(receipt.capturedAt);
    if (!Number.isFinite(time) || time > now || receipt.source?.httpStatus !== 200 || receipt.source?.capturedAt !== receipt.capturedAt || !ENDPOINTS.some(endpoint => receipt.source?.endpoint === endpoint + ' · getTransaction (finalized, json, version <= 0)')) return null;
    if (receipt.payload?.jsonrpc !== '2.0' || receipt.payload.id !== 1 || Object.hasOwn(receipt.payload, 'error') || !/^[a-f0-9]{64}$/.test(receipt.payloadSha256 ?? '') || await sha256(receipt.payload) !== receipt.payloadSha256) return null;
    const source = { httpStatus: 200, transport: 'recorded_finalized_rpc', name: 'Finalized migration RPC receipt', provider: receipt.source.endpoint.startsWith(ENDPOINTS[0]) ? 'PublicNode' : 'Solana public RPC', endpoint: receipt.source.endpoint, url: `https://explorer.solana.com/tx/${signature}` };
    const result = await verifyTransaction({ reference: { kind: 'migration', mint: address, signature, poolAddress: receipt.destinationPool }, response: { payload: receipt.payload, capturedAt: receipt.capturedAt, source }, sourceId: 'R2' });
    if (result.status !== 'instruction_observed' || result.transactionSucceeded !== true || result.instructionVerified !== true || result.conflicts.length || !result.instructions.some(i => i.mint === address && i.poolAddress === receipt.destinationPool)) return null;
    return { ...result, verificationBasis: 'cached_finalized_rpc_receipt', commitment: 'finalized', receiptCapturedAt: receipt.capturedAt,
      receiptUrl: 'https://github.com/javohiryusujanov-max/mintlens/blob/main/evidence/capabilities/migration-finalized-rpc-receipt.json',
      detail: 'A saved, real finalized RPC response was hash-checked and decoded again for this exact mint, signature and PumpSwap destination. No live RPC request was made for this cached verification.' };
  } catch { return null; }
}
export const readCapturedMigration = (address, signature) => verifyMigrationReceipt(captured, address, signature);
