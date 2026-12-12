import { mintAddress, sha256 } from '../worker/core.mjs';
import { transactionSignature } from './liquidity-events.mjs';

// Interface facts from the official IDLs, pinned for reproducibility. No downloaded code runs.
export const PUMP_LAYOUT = Object.freeze({
  revision: 'e244b35ba70864c029411e81ed1bbd4dee4d2926',
  amm: 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA',
  bonding: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',
  withdraw: [183, 18, 70, 156, 148, 109, 161, 34],
  migrate: [155, 234, 231, 146, 236, 158, 162, 30],
  migrateV2: [187, 203, 18, 31, 206, 237, 254, 41],
  ammIdlSha256: 'b7d8c57a4d9c4dd0109a9ab893052352333252d4eedced10ac091d4d66cab89b',
  bondingIdlSha256: 'a6c28543705f154d55215f6b12ecebdd1208bde6b68ea3b0dd30021b522a09c7',
});
const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function decodeBase58(value) {
  if (typeof value !== 'string' || !value.length || value.length > 2048) throw new Error('Invalid instruction encoding.');
  let integer = 0n;
  for (const c of value) { const digit = alphabet.indexOf(c); if (digit < 0) throw new Error('Invalid instruction encoding.'); integer = integer * 58n + BigInt(digit); }
  const tail = []; while (integer) { tail.unshift(Number(integer & 255n)); integer >>= 8n; }
  return new Uint8Array([...new Array(value.match(/^1*/)[0].length).fill(0), ...tail]);
}
const key = value => { try { return mintAddress(value); } catch { return null; } };

// Runtime log lines, not "Program log:" text. Failed ancestors roll back a successful CPI.
function executionTrace(logs, program) {
  if (!Array.isArray(logs) || logs.length > 20000) return null;
  const stack = []; const nodes = [];
  for (const line of logs) {
    if (typeof line !== 'string') return null;
    let match = /^Program ([1-9A-HJ-NP-Za-km-z]{32,44}) invoke \[(\d+)\]$/.exec(line);
    if (match) {
      const depth = Number(match[2]); if (depth !== stack.length + 1) return null;
      const node = { program: match[1], depth, status: 'pending', ancestors: [...stack] }; stack.push(node);
      if (node.program === program) nodes.push(node);
    } else if ((match = /^Program ([1-9A-HJ-NP-Za-km-z]{32,44}) (success|failed:.*)$/.exec(line))) {
      const node = stack.pop(); if (!node || node.program !== match[1]) return null;
      node.status = match[2] === 'success' ? 'success' : 'failed';
    }
  }
  if (stack.length) return null;
  return nodes;
}

export async function verifyTransaction({ reference, response, sourceId }) {
  if (!['migration', 'removal'].includes(reference.kind)) throw new Error('Unsupported saved transaction reference.');
  if (!transactionSignature(reference.signature)) throw new Error('Invalid saved transaction reference.');
  mintAddress(reference.mint);
  const source = { id: sourceId, ...response.source, capturedAt: response.capturedAt, sha256: await sha256(response.payload) };
  const result = response.payload?.result;
  const report = { status: 'inconclusive', kind: reference.kind, signature: reference.signature, source, slot: null, blockTime: null,
    instructions: [], conflicts: [], transactionSucceeded: null, instructionVerified: false,
    scope: 'RPC corroboration and decoded instructions do not establish fraud, full net liquidity change, actual token outputs or executable depth.' };
  if (result === null) return { ...report, status: 'not_found', detail: 'This RPC returned no transaction. Pruning, indexing or availability may limit history; absence is not proof that the transaction never occurred.' };
  if (!result || !Number.isSafeInteger(result.slot) || result.slot < 0 || !result.meta || !Object.hasOwn(result.meta, 'err')
    || !Array.isArray(result.transaction?.signatures) || result.transaction.signatures[0] !== reference.signature) return { ...report, status: 'identity_mismatch', detail: 'The RPC transaction structure or signature does not match the saved reference.' };
  report.slot = result.slot;
  if (Number.isSafeInteger(result.blockTime) && result.blockTime > 0 && result.blockTime <= 8640000000000) report.blockTime = new Date(result.blockTime * 1000).toISOString();
  report.transactionSucceeded = result.meta.err === null;
  if (!report.transactionSucceeded) return { ...report, status: 'transaction_failed', detail: 'RPC reports transaction failure; this response cannot confirm a committed liquidity operation.' };
  if (reference.slot !== undefined && reference.slot !== result.slot) report.conflicts.push('provider_slot_differs');
  if (reference.timestamp && (!report.blockTime || Date.parse(reference.timestamp) !== Date.parse(report.blockTime))) report.conflicts.push('provider_time_unconfirmed_or_differs');
  if (report.blockTime && Date.parse(report.blockTime) > Date.parse(response.capturedAt) + 30000) report.conflicts.push('rpc_time_in_future');
  const message = result.transaction.message;
  const staticKeys = message?.accountKeys;
  const loaded = result.meta.loadedAddresses;
  if (!Array.isArray(staticKeys) || !Array.isArray(message.instructions)) return { ...report, detail: 'The RPC omitted the compiled instruction/account representation.' };
  const keys = [...staticKeys, ...(loaded?.writable ?? []), ...(loaded?.readonly ?? [])];
  if (keys.length > 1024 || keys.some(value => !key(value))) return { ...report, detail: 'The RPC account keys are incomplete or malformed.' };
  const at = index => Number.isInteger(index) && index >= 0 && index < keys.length ? keys[index] : null;
  const program = reference.kind === 'migration' ? PUMP_LAYOUT.bonding : PUMP_LAYOUT.amm;
  if (reference.kind !== 'migration' && reference.dex !== 'pumpswap') return { ...report, status: 'transaction_confirmed', detail: 'Transaction succeeded. This venue has no pinned instruction decoder in this version.' };
  const flattened = [];
  if (!Array.isArray(result.meta.innerInstructions ?? [])) return { ...report, detail: 'Inner-instruction metadata is malformed.' };
  for (const [index, instruction] of message.instructions.entries()) {
    flattened.push({ instruction, index, inner: false });
    const groups = (result.meta.innerInstructions ?? []).filter(group => group.index === index);
    if (groups.length > 1 || groups.some(group => !Array.isArray(group.instructions))) return { ...report, detail: 'Inner-instruction metadata is ambiguous.' };
    for (const child of groups[0]?.instructions ?? []) flattened.push({ instruction: child, index, inner: true });
  }
  if (flattened.length > 2000) return { ...report, detail: 'Instruction coverage exceeds this decoder limit.' };
  const target = flattened.filter(item => at(item.instruction.programIdIndex) === program);
  const trace = executionTrace(result.meta.logMessages, program);
  const traceMatches = trace !== null && trace.length === target.length;
  for (const [ordinal, item] of target.entries()) {
    const { instruction: ix, inner, index } = item;
    let data; try { data = decodeBase58(ix.data); } catch { continue; }
    const isV2 = reference.kind === 'migration' && PUMP_LAYOUT.migrateV2.every((byte, i) => data[i] === byte);
    const discriminator = reference.kind === 'migration' ? isV2 ? PUMP_LAYOUT.migrateV2 : PUMP_LAYOUT.migrate : PUMP_LAYOUT.withdraw;
    if (data.length < 8 || !discriminator.every((byte, i) => data[i] === byte)) continue;
    const u64 = offset => new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(offset, true);
    const node = traceMatches ? trace[ordinal] : null;
    const executed = !inner || !!node && node.status === 'success' && node.ancestors.every(parent => parent.status === 'success')
      && Number.isInteger(ix.stackHeight) && ix.stackHeight === node.depth;
    if (!executed || !Array.isArray(ix.accounts) || ix.accounts.some(index => !at(index))) continue;
    const accounts = ix.accounts.map(at);
    if (reference.kind === 'migration') {
      const ammIndex = isV2 ? 9 : 8, poolIndex = isV2 ? 10 : 9, selfIndex = isV2 ? 26 : 23;
      if (data.length !== 8 || accounts.length < (isV2 ? 27 : 25) || accounts[2] !== reference.mint || accounts[ammIndex] !== PUMP_LAYOUT.amm
        || accounts[selfIndex] !== PUMP_LAYOUT.bonding || !key(accounts[poolIndex]) || accounts[poolIndex] === reference.mint || isV2 && accounts[3] === reference.mint) continue;
      if (reference.poolAddress && reference.poolAddress !== accounts[poolIndex]) { report.conflicts.push('provider_destination_pool_differs'); continue; }
      report.instructions.push({ kind: isV2 ? 'migrate_v2' : 'migrate', program, poolAddress: accounts[poolIndex], mint: accounts[2], ...(isV2 ? { quoteMint: accounts[3] } : {}), topLevelIndex: index, inner });
    } else {
      if (data.length !== 32 || accounts.length < 15 || accounts[0] !== reference.poolAddress || accounts[3] !== reference.baseToken || accounts[4] !== reference.quoteToken || accounts[14] !== PUMP_LAYOUT.amm || u64(8) === 0n) continue;
      report.instructions.push({ kind: 'withdraw', program, poolAddress: accounts[0], baseToken: accounts[3], quoteToken: accounts[4], topLevelIndex: index, inner,
        lpTokenInputRaw: u64(8).toString(), minimumBaseOutputRaw: u64(16).toString(), minimumQuoteOutputRaw: u64(24).toString() });
    }
  }
  report.instructionVerified = report.instructions.length > 0 && report.conflicts.length === 0;
  report.decoder = { revision: PUMP_LAYOUT.revision, idlSha256: reference.kind === 'migration' ? PUMP_LAYOUT.bondingIdlSha256 : PUMP_LAYOUT.ammIdlSha256,
    url: `https://github.com/pump-fun/pump-public-docs/blob/${PUMP_LAYOUT.revision}/idl/${reference.kind === 'migration' ? 'pump.json' : 'pump_amm.json'}` };
  return { ...report, status: report.conflicts.length ? 'conflict' : report.instructionVerified ? 'instruction_observed' : 'transaction_confirmed',
    detail: report.instructionVerified ? 'Successful transaction contains a matching operation decoded using the pinned official IDL. Minimum output arguments are not actual received quantities.'
      : 'Transaction succeeded, but this response does not establish a matching committed operation. Unsupported, missing or rolled-back inner calls are not promoted.' };
}
