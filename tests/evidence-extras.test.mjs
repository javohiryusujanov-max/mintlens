import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeActiveBoosts, createPublicForensicReaders, PUBLIC_RPC } from '../worker/public-forensics.mjs';
import { verifyRaydiumPool, RAYDIUM_V4 } from '../src/raydium-verification.mjs';
import { decodeBase58 } from '../src/solana-verification.mjs';
import { createPublicResearchApi } from '../worker/public-api.mjs';
import { research } from '../worker/core.mjs';
import { MINT, OTHER_MINT, POOL_A, POOL_B, raw } from './fixtures.mjs';
import { TX } from './event-fixtures.mjs';

const pair = (address = POOL_A, active = 10) => ({ chainId: 'solana', pairAddress: address, baseToken: { address: MINT }, quoteToken: { address: OTHER_MINT }, boosts: { active } });
const req = (path, body) => new Request(`https://mintlens.test${path}`, { method: 'POST', headers: { Origin: 'https://mintlens.test', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const researcher = async address => { const fixture = raw(); fixture.pools.payload.data[0].relationships.dex.data.id = 'raydium'; return research(address, { mode: 'live', collector: async () => fixture }); };
const start = async api => (await (await api(req('/api/research', { address: MINT }))).json()).report;
const poolResponse = () => {
  const data = Buffer.alloc(RAYDIUM_V4.bytes); data.writeBigUInt64LE(1n, 0); data.set(decodeBase58(MINT), 400); data.set(decodeBase58(OTHER_MINT), 432);
  return { payload: { jsonrpc: '2.0', id: 1, result: { context: { slot: 100 }, value: { executable: false, owner: RAYDIUM_V4.program, data: [data.toString('base64'), 'base64'] } } }, source: {}, capturedAt: new Date().toISOString() };
};

test('boost counts are token-scoped and repeated pool values are not added or called complete history', async () => {
  const result = await normalizeActiveBoosts(MINT, [pair(), pair(), pair(POOL_B)], {});
  assert.equal(result.activeBoostUnits, 10); assert.equal(result.matchingPools, 2); assert.equal(result.historicalCompleteness, 'not_established');
  const quote = pair(); quote.baseToken.address = OTHER_MINT; quote.quoteToken.address = MINT;
  assert.equal((await normalizeActiveBoosts(MINT, [quote], {})).activeBoostUnits, null);
});

test('conflicting, absent and malformed boost fields cannot silently become a clean zero', async () => {
  const disagree = await normalizeActiveBoosts(MINT, [pair(), pair(POOL_B, 20)], {});
  assert.equal(disagree.disagreement, true); assert.equal(disagree.activeBoostUnits, null);
  const duplicateConflict = await normalizeActiveBoosts(MINT, [pair(), pair(POOL_A, 20)], {});
  assert.equal(duplicateConflict.status, 'partial'); assert.equal(duplicateConflict.disagreement, true);
  assert.equal((await normalizeActiveBoosts(MINT, [], {})).activeBoostUnits, null);
  const missing = pair(); delete missing.boosts;
  assert.equal((await normalizeActiveBoosts(MINT, [missing], {})).activeBoostUnits, null);
  assert.equal((await normalizeActiveBoosts(MINT, [pair(POOL_A, -1)], {})).status, 'partial');
  await assert.rejects(normalizeActiveBoosts(MINT, { pairs: [] }, {}), /Invalid boost/);
});

test('Raydium checks exact owner, packed layout and mint while leaving migration origin unverified', async () => {
  const result = await verifyRaydiumPool({ address: MINT, poolAddress: POOL_A, response: poolResponse() });
  assert.equal(result.status, 'pool_account_verified'); assert.equal(result.mintSide, 'base'); assert.equal(result.migrationVerified, false);
  assert.match(result.source.sha256, /^[a-f0-9]{64}$/);
  const wrongOwner = poolResponse(); wrongOwner.payload.result.value.owner = MINT;
  assert.equal((await verifyRaydiumPool({ address: MINT, poolAddress: POOL_A, response: wrongOwner })).status, 'unsupported_program');
  const wrongMint = poolResponse(); const bytes = Buffer.from(wrongMint.payload.result.value.data[0], 'base64'); bytes.fill(0, 400, 464); wrongMint.payload.result.value.data[0] = bytes.toString('base64');
  assert.equal((await verifyRaydiumPool({ address: MINT, poolAddress: POOL_A, response: wrongMint })).status, 'mint_mismatch');
  const truncated = poolResponse(); truncated.payload.result.value.data[0] = 'AA==';
  assert.equal((await verifyRaydiumPool({ address: MINT, poolAddress: POOL_A, response: truncated })).status, 'unsupported_layout');
});

test('extra readers use only fixed read-only endpoints and return honest unavailable states', async () => {
  const calls = []; const reader = createPublicForensicReaders({ fetcher: async (url, init) => {
    calls.push(url); assert.equal(init.credentials, 'omit');
    if (url === PUBLIC_RPC) { const p = JSON.parse(init.body); assert.equal(p.method, 'getAccountInfo'); assert.equal(p.params[0], POOL_A); assert.equal(p.params[1].encoding, 'base64'); return Response.json(poolResponse().payload); }
    assert.equal(url, `https://api.dexscreener.com/token-pairs/v1/solana/${MINT}`); return Response.json([pair()]);
  } });
  assert.equal((await reader.boosts(MINT)).activeBoostUnits, 10);
  assert.equal((await reader.raydiumPool(MINT, POOL_A)).status, 'pool_account_verified'); assert.equal(calls.length, 2);
  const failed = createPublicForensicReaders({ fetcher: async () => { throw new TypeError('CORS'); } });
  assert.equal((await failed.boosts(MINT)).status, 'unavailable'); assert.equal((await failed.raydiumPool(MINT, POOL_A)).migrationVerified, false);
});

test('submitted historical signatures need syntax, origin and recent mint context, never a fake stream record', async () => {
  let calls = 0; const api = createPublicResearchApi({ researcher, forensicReaders: { verifyMigration: async (address, reference) => {
    calls++; assert.equal(address, MINT); assert.equal(reference.signature, TX); assert.equal(reference.provenance, 'submitted_reference');
    return { status: 'not_found', instructionVerified: false };
  } } });
  const report = await start(api), args = { address: MINT, reportId: report.id };
  assert.equal((await api(req('/api/migration-reference', { ...args, signature: 'not-a-signature' }))).status, 400);
  assert.equal(calls, 0);
  const response = await (await api(req('/api/migration-reference', { ...args, signature: TX }))).json();
  assert.equal(response.result.referenceProvenance, 'submitted_reference'); assert.equal(response.result.instructionVerified, false); assert.equal(calls, 1);
  assert.equal((await api(req('/api/migration-transaction', { ...args, signature: TX }))).status, 409);
});

test('Raydium pool checks must select an actual returned matching venue and cache their one read', async () => {
  let calls = 0; const api = createPublicResearchApi({ researcher, forensicReaders: { raydiumPool: async (address, poolAddress) => {
    calls++; assert.equal(address, MINT); assert.equal(poolAddress, POOL_A); return { status: 'pool_account_verified', migrationVerified: false };
  } } });
  const report = await start(api), args = { address: MINT, reportId: report.id, poolAddress: POOL_A };
  assert.equal((await api(req('/api/raydium-pool', { ...args, poolAddress: POOL_B }))).status, 409); assert.equal(calls, 0);
  const first = await (await api(req('/api/raydium-pool', args))).json(); const cached = await (await api(req('/api/raydium-pool', args))).json();
  assert.equal(first.providerReads, 1); assert.equal(cached.providerReads, 0); assert.equal(calls, 1);
});

test('explicit pool references retain submitted provenance and still need recent mint context and canonical addresses',async()=>{
  let calls=0; const api=createPublicResearchApi({researcher,forensicReaders:{raydiumPool:async(address,pool)=>{calls++;return {status:'mint_mismatch',poolAddress:pool,migrationVerified:false};}}});
  const report=await start(api),args={address:MINT,reportId:report.id,poolAddress:POOL_B};
  assert.equal((await api(req('/api/raydium-pool-reference',{...args,poolAddress:'https://example.test'}))).status,400);assert.equal(calls,0);
  const response=await (await api(req('/api/raydium-pool-reference',args))).json();
  assert.equal(calls,1);assert.equal(response.result.poolProvenance,'submitted_pool_reference');assert.equal(response.result.status,'mint_mismatch');assert.equal(response.result.migrationVerified,false);
});
