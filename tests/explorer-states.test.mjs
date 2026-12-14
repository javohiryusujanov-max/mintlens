import test from 'node:test';
import assert from 'node:assert/strict';
import { migrationStatus, buildEvidenceBrief, evidenceBriefText, parseExplorerRoute, explorerHash, explorerShareUrl, resolveChartPool, MIGRATION_EXAMPLE } from '../web/explorer.js';

const solMint = 'So11111111111111111111111111111111111111112';
test('live report links round-trip the exact mint and pool without an arbitrary signature or endpoint', () => {
  const hash = explorerHash(MIGRATION_EXAMPLE.mint, MIGRATION_EXAMPLE.destinationPool);
  assert.deepEqual(parseExplorerRoute(hash), { mint: MIGRATION_EXAMPLE.mint, pool: MIGRATION_EXAMPLE.destinationPool });
  assert.deepEqual(parseExplorerRoute('#explorer'), { mint: null, pool: null });
  assert.deepEqual(parseExplorerRoute(explorerHash(solMint)), { mint: solMint, pool: null });
});
test('invalid and ambiguous share links fail before a default lookup can replace the intended mint', () => {
  for (const hash of ['#explorer?mint=USDC', '#explorer?mint=', '#explorer?mint=%3Cscript%3E', '#explorer?pool=' + solMint,
    '#explorer?mint=' + solMint + '&pool=wrong', '#explorer?mint=' + solMint + '&mint=' + MIGRATION_EXAMPLE.mint,
    '#explorer?mint=' + solMint + '&pool=' + solMint + '&pool=' + MIGRATION_EXAMPLE.destinationPool,
    '#explorer?mint=' + solMint + '&endpoint=https://example.com', '#explorer?mint=' + solMint + '&signature=untrusted',
    '#case/anything', '#explorer?mint=' + solMint + '?pool=' + solMint, '#explorer?' + 'x'.repeat(513)]) assert.throws(() => parseExplorerRoute(hash));
});
test('copied report links discard credentials, search tokens and unrelated hash fields', () => {
  const link = explorerShareUrl('https://username:DO-NOT-COPY@mintlens.test/workspace?access_token=DO-NOT-COPY#case/private', solMint, MIGRATION_EXAMPLE.destinationPool);
  const url = new URL(link);
  assert.equal(url.origin, 'https://mintlens.test'); assert.equal(url.pathname, '/workspace'); assert.equal(url.search, ''); assert.equal(url.username, ''); assert.equal(url.password, '');
  assert.deepEqual(parseExplorerRoute(url.hash), { mint: solMint, pool: MIGRATION_EXAMPLE.destinationPool });
  assert.doesNotMatch(link, /DO-NOT-COPY|private|access_token/);
  assert.throws(() => explorerShareUrl('javascript:alert(1)', solMint));
});
test('an explicit shared pool never substitutes the activity leader or migration destination', () => {
  const pools = [{ address: solMint, name: 'Leader', volume24hUsd: 100 }, { address: MIGRATION_EXAMPLE.destinationPool, name: 'Shared', volume24hUsd: 1 }];
  assert.deepEqual(resolveChartPool(pools, MIGRATION_EXAMPLE.destinationPool, solMint), { pool: MIGRATION_EXAMPLE.destinationPool, missing: false });
  assert.deepEqual(resolveChartPool(pools, MIGRATION_EXAMPLE.mint, solMint), { pool: '', missing: true });
  assert.deepEqual(resolveChartPool([], MIGRATION_EXAMPLE.destinationPool), { pool: '', missing: true });
  assert.equal(pools[0].volume24hUsd, 100);
});
test('unshared lookups retain the preferred migration pool and the existing activity ordering', () => {
  const pools = [{ address: solMint, name: 'Leader', volume24hUsd: 100 }, { address: MIGRATION_EXAMPLE.destinationPool, name: 'Migration', volume24hUsd: 1 }];
  assert.equal(resolveChartPool(pools).pool, solMint);
  assert.equal(resolveChartPool(pools, '', MIGRATION_EXAMPLE.destinationPool).pool, MIGRATION_EXAMPLE.destinationPool);
  assert.deepEqual(resolveChartPool([]), { pool: '', missing: false });
});

test('migration presentation distinguishes an unrun check from unavailable RPC history', () => {
  assert.equal(migrationStatus().label, 'Not checked');
  const result = migrationStatus({ verification: { status: 'not_found', instructionVerified: false } });
  assert.equal(result.label, 'RPC history unavailable');
  assert.equal(result.verified, false);
  assert.match(result.note, /remains unverified/);
});
test('a successful transaction or a provider migration report cannot become a verified verdict', () => {
  assert.equal(migrationStatus({ verification: { status: 'transaction_confirmed', instructionVerified: false } }).verified, false);
  assert.equal(migrationStatus({ observation: { records: [{ signature: 'synthetic-provider-reference' }] } }).label, 'Reported · needs verification');
  assert.equal(migrationStatus({ verification: { status: 'instruction_observed', instructionVerified: true } }).verified, true);
});
test('a verification retry has a pending state instead of presenting the previous verdict as current', () => {
  const result = migrationStatus({ pending: true, verification: { status: 'instruction_observed', instructionVerified: true } });
  assert.equal(result.label, 'Checking transaction');
  assert.equal(result.verified, false);
});
test('an empty prospective migration window stays distinct from historical verification', () => {
  const result = migrationStatus({ observation: { status: 'available', records: [] } });
  assert.equal(result.label, 'No new report in window');
  assert.equal(result.verified, false);
  assert.match(result.note, /cannot rule out an earlier migration/);
  assert.equal(migrationStatus({ error: 'HTTP request unavailable' }).label, 'Check unavailable');
});

const briefReport = (liquidity = null) => ({ completedAt: '2026-12-12T12:00:00.000Z', facts: { address: 'synthetic-mint', pools: [{ address: 'synthetic-pool' }], poolCount: 1, sampledLiquidityUsd: liquidity }, sources: [{ id: 'E3', status: 'available', observedAt: '2026-12-12T11:59:59.000Z', sha256: 'synthetic-hash' }] });
test('evidence brief distinguishes missing liquidity, observed zero, and tiny positive balances', () => {
  assert.match(buildEvidenceBrief(briefReport()).unresolved[0].text, /missing data is not zero/);
  assert.match(buildEvidenceBrief(briefReport(0)).observations[0].text, /\$0.00 reported/);
  assert.match(buildEvidenceBrief(briefReport(.000001)).observations[0].text, /\$0.000001 reported/);
  assert.match(buildEvidenceBrief(briefReport(1e-12)).observations[0].text, /1.0000e-12 USD reported/);
});
test('evidence brief requires matching mint, pool, and successful transaction for a migration observation', () => {
  const report = briefReport(10), verification = { instructionVerified: true, transactionSucceeded: true, instructions: [{ mint: 'other-mint', poolAddress: 'synthetic-pool' }] };
  const verified = value => buildEvidenceBrief(report, { verification: value }).observations.some(row => row.text.includes('successful Pump.fun'));
  assert.equal(verified(verification), false);
  verification.instructions[0].mint = 'synthetic-mint';
  assert.equal(verified(verification), true);
  assert.equal(verified({ ...verification, transactionSucceeded: false }), false);
  assert.equal(verified({ ...verification, instructions: [{ mint: 'synthetic-mint', poolAddress: 'other-pool' }] }), false);
});
test('evidence brief never turns absent authorities into revocation or active controls into fraud', () => {
  assert.match(buildEvidenceBrief(briefReport()).unresolved.find(row => /authority/.test(row.text)).text, /unavailable/);
  const context = { account: { status: 'available', address: 'synthetic-mint', mintAuthority: 'active', freezeAuthority: 'active' } };
  assert.match(buildEvidenceBrief(briefReport(), { context }).observations[0].text, /Issuer controls alone do not establish fraud/);
  context.account.address = 'other-mint';
  assert.equal(buildEvidenceBrief(briefReport(), { context }).observations.length, 0);
});
test('evidence brief separates unavailable quote reads from definitive no-route responses', () => {
  const quotes = { rows: [{ usd: 100, status: 'available', outputMint: 'synthetic-mint' }, { usd: 500, status: 'no_route' }, { usd: 2500, status: 'unavailable' }] };
  const brief = buildEvidenceBrief(briefReport(), { quotes });
  assert.match(brief.observations[0].text, /1\/4 indicative/);
  assert.match(brief.unresolved.at(-1).text, /1 sizes returned no route; 2 are pending or unavailable/);
  quotes.rows[0].outputMint = 'other-mint';
  assert.equal(buildEvidenceBrief(briefReport(), { quotes }).observations.length, 0);
});
test('copied evidence brief preserves original cached timestamps and limits receipt fields', () => {
  const report = briefReport(10); report.sources[0].headers = { authorization: 'DO-NOT-COPY' };
  const brief = buildEvidenceBrief(report, { cache: { hit: true, stale: true }, context: { account: { source: { id: 'R1', capturedAt: '2026-12-12T12:01:00.000Z', secret: 'DO-NOT-COPY' } } } });
  const text = evidenceBriefText(brief);
  assert.match(text, /2026-12-12T12:00:00.000Z · Cached snapshot/);
  assert.match(text, /CoinGecko · Pool sample: 2026-12-12T11:59:59.000Z/);
  assert.match(text, /Solana RPC · Mint account: 2026-12-12T12:01:00.000Z/);
  assert.doesNotMatch(text + JSON.stringify(brief), /DO-NOT-COPY/);
  assert.match(text, /not an AI investigation or a safety rating/);
});

test('expired pool bindings refresh automatically once and retain the exact mint and selected pool', async()=>{
 const {readWithReportRefresh}=await import('../web/explorer.js');const calls=[];let refreshes=0;
 const read=async(path,args)=>{calls.push(args);if(calls.length===1)throw Object.assign(new Error('expired'),{status:409});return{ok:true};};
 const result=await readWithReportRefresh(read,'/api/history',{address:'mint',poolAddress:'pool',reportId:'old'},async()=>{refreshes++;return{report:{id:'fresh',facts:{address:'mint',pools:[{address:'pool'}]}}};});
 assert.equal(result.ok,true);assert.equal(refreshes,1);assert.deepEqual(calls[1],{address:'mint',poolAddress:'pool',reportId:'fresh'});
 let reads=0;await assert.rejects(readWithReportRefresh(async()=>{reads++;throw Object.assign(new Error('expired'),{status:409});},'/api/pool',{address:'mint',poolAddress:'pool'},async()=>({report:{id:'fresh',facts:{address:'mint',pools:[{address:'pool'}]}}})),/expired/);assert.equal(reads,2);
});
test('automatic binding refresh rejects changed token or removed pool without substituting another chart',async()=>{
 const {readWithReportRefresh}=await import('../web/explorer.js');let calls=0;const read=async()=>{calls++;throw Object.assign(new Error('expired'),{status:409});};
 for(const facts of [{address:'other',pools:[{address:'pool'}]},{address:'mint',pools:[{address:'different'}]}])await assert.rejects(readWithReportRefresh(read,'/api/history',{address:'mint',poolAddress:'pool'},async()=>({report:{id:'fresh',facts}})),/match|no longer/);
 assert.equal(calls,2);
});
test('CLMM skew is a transparent heuristic and activity sorting neither modifies balances nor claims trust',async()=>{
 const {poolLiquidityWarning,selectPools}=await import('../web/explorer.js');
 const flagged={address:'a',name:'Minor / USDC',dex:'raydium-clmm',liquidityUsd:5.9e9,volume24hUsd:377000};const active={address:'b',name:'SOL / USDC',dex:'orca',liquidityUsd:1e7,volume24hUsd:2e7};
 assert.match(poolLiquidityWarning(flagged).detail,/not proof of spoofing/);assert.equal(poolLiquidityWarning({...flagged,volume24hUsd:null}),null);assert.equal(poolLiquidityWarning({...flagged,dex:'raydium'}),null);assert.equal(poolLiquidityWarning({...flagged,volume24hUsd:1e9}),null);
 const rows=[flagged,active];assert.equal(selectPools(rows,'','relevance')[0].address,'b');assert.equal(rows[0].liquidityUsd,5.9e9);assert.equal(rows[0].address,'a');
});
