import { mintAddress, sha256 } from '../worker/core.mjs';
import { decodeBase58 } from './solana-verification.mjs';

// Official raydium-amm AmmInfo: packed 752-byte layout at this revision.
export const RAYDIUM_V4 = Object.freeze({ program: '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8',
  revision: '9c54069c6bd86d52cd6622705b98c274ee33ba4a', bytes: 752,
  baseMintOffset: 400, quoteMintOffset: 432 });

export async function verifyRaydiumPool({ address, poolAddress, response }) {
  mintAddress(address); mintAddress(poolAddress);
  const p = response.payload;
  if (p?.jsonrpc !== '2.0' || p.id !== 1 || p.error || !Number.isSafeInteger(p.result?.context?.slot) || !Object.hasOwn(p.result, 'value')) throw new Error('Invalid pool RPC response.');
  const source = { id: 'R3', ...response.source, capturedAt: response.capturedAt, sha256: await sha256(p) };
  const report = { address, poolAddress, source, slot: p.result.context.slot, migrationVerified: false,
    decoder: { revision: RAYDIUM_V4.revision, sha256: '52ce5407aa5343d93965c8ab20861e4aaf62dbb84f73f047dc666d73d14998d8', url: `https://github.com/raydium-io/raydium-amm/blob/${RAYDIUM_V4.revision}/program/src/state.rs` },
    scope: 'This checks the Raydium AMM v4 pool account and mint relationship. It does not establish the origin of liquidity, migration, LP burning, reserve balances or safety.' };
  const value = p.result.value;
  if (value === null) return { ...report, status: 'not_found', detail: 'The RPC returned no pool account at this slot.' };
  if (value.owner !== RAYDIUM_V4.program) return { ...report, status: 'unsupported_program', detail: 'This account is not owned by the pinned Raydium AMM v4 program. CPMM and CLMM use different layouts.' };
  if (value.executable !== false || !Array.isArray(value.data) || value.data[1] !== 'base64' || typeof value.data[0] !== 'string' || value.data[0].length > 2048) throw new Error('Invalid Raydium account data.');
  const bytes = Uint8Array.from(atob(value.data[0]), c => c.charCodeAt(0));
  if (bytes.length !== RAYDIUM_V4.bytes) return { ...report, status: 'unsupported_layout', detail: 'The returned account length does not match the pinned layout.' };
  const view = new DataView(bytes.buffer), status = view.getBigUint64(0, true);
  if (status < 1n || status > 7n) return { ...report, status: 'uninitialized_or_unknown', detail: 'The pool status is not a supported initialized state.' };
  const mint = decodeBase58(address);
  const matches = offset => mint.every((byte, index) => byte === bytes[offset + index]);
  const base = matches(RAYDIUM_V4.baseMintOffset), quote = matches(RAYDIUM_V4.quoteMintOffset);
  if (base === quote) return { ...report, status: 'mint_mismatch', detail: 'The pool account does not identify this mint on exactly one side.' };
  return { ...report, status: 'pool_account_verified', owner: value.owner, poolStatus: status.toString(), mintSide: base ? 'base' : 'quote',
    detail: 'RPC owner, initialized account layout and exact token mint relationship match the pinned Raydium AMM v4 definition. The liquidity origin remains unverified.' };
}
