import { MIGRATION_EXAMPLE } from '../web/explorer.js';
import { createPublicForensicReaders } from '../worker/public-forensics.mjs';
import { KeylessOnchainClient } from '../worker/keyless-rest.mjs';
import { mintAddress } from '../worker/core.mjs';
import { transactionSignature } from '../src/liquidity-events.mjs';

const args = process.argv.slice(2);
const [mint, signature, ...extra] = args.length ? args : [MIGRATION_EXAMPLE.mint, MIGRATION_EXAMPLE.signature];
const expectedPool = mint === MIGRATION_EXAMPLE.mint && signature === MIGRATION_EXAMPLE.signature ? MIGRATION_EXAMPLE.destinationPool : null;
if (extra.length || !transactionSignature(signature)) throw new Error('Usage: node scripts/check-migration.mjs <mint> <transaction-signature>');
mintAddress(mint);
const check = await createPublicForensicReaders().verifyMigration(mint, { signature, ...(expectedPool ? { destinationPool: expectedPool } : {}), transactionUrl: `https://explorer.solana.com/tx/${signature}` });
let pool = null;
if (check.instructionVerified) {
  try { const result = await new KeylessOnchainClient().inspect(mint, check.instructions[0].poolAddress);
    pool = { address: result.poolAddress, dex: result.facts.dex, mintRelationshipVerified: result.address === mint, capturedAt: result.capturedAt, source: result.source }; }
  catch { pool = { status: 'unavailable' }; }
}
console.log(JSON.stringify({ mode: 'live', mint, signature, check, coingeckoPool: pool }, null, 2));
if (!check.instructionVerified || !pool?.mintRelationshipVerified || pool.dex !== 'pumpswap') process.exitCode = 1;
