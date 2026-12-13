import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicResearchApi } from '../worker/public-api.mjs';
import { research, poolObservation, normalize, tokenImageUrl } from '../worker/core.mjs';
import { selectPools } from '../web/explorer.js';
import { MINT, POOL_A, POOL_B, raw, pool } from './fixtures.mjs';
const request = (path, body, options = {}) => new Request(`https://mintlens.test${path}`, { method: 'POST', headers: { Origin: 'https://mintlens.test', 'Content-Type': 'application/json', ...options.headers }, body: JSON.stringify(body) });
const report = async address => research(address, { mode: 'live', collector: async () => raw() });

test('public lookups reject foreign origins, invalid identities and extra fields before provider reads', async () => {
  let calls = 0;
  const api = createPublicResearchApi({ researcher: () => { calls++; throw new Error('Unexpected'); } });
  for (const req of [request('/api/research', { address: MINT }, { headers: { Origin: 'https://foreign.test' } }), request('/api/research', { address: 'USDC' }), request('/api/research', { address: MINT, code: 'anything' })]) assert.ok((await api(req)).status >= 400);
  assert.equal(calls, 0); assert.equal(await api(request('/api/unknown', {})), null);
  assert.equal((await api(new Request('https://mintlens.test/api/research'))).status, 405);
});

test('public evidence is live, excludes raw payloads and shares cached reads', async () => {
  let calls = 0, clock = Date.now();
  const api = createPublicResearchApi({ researcher: async address => { calls++; return report(address); }, now: () => clock });
  const first = await (await api(request('/api/research', { address: MINT }))).json();
  assert.equal(first.report.mode, 'live'); assert.equal(first.aiGenerated, false); assert.equal(first.providerReads, 3);
  assert.ok(first.report.sources.every(source => !Object.hasOwn(source, 'payload')));
  const second = await (await api(request('/api/research', { address: MINT }))).json();
  assert.equal(second.report.id, first.report.id); assert.equal(second.providerReads, 0); assert.equal(calls, 1);
  clock += 120001;
  const next = await (await api(request('/api/research', { address: MINT }))).json();
  assert.notEqual(next.report.id, first.report.id); assert.equal(calls, 2);
});

test('concurrent requests coalesce; provider failures stay failures for every reader', async () => {
  let release, calls = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const api = createPublicResearchApi({ researcher: async address => { calls++; await gate; return report(address); } });
  const a = api(request('/api/research', { address: MINT }));
  const b = api(request('/api/research', { address: MINT }));
  await new Promise(resolve => setTimeout(resolve, 10)); release();
  const values = await Promise.all([a,b]); assert.equal(calls, 1); assert.ok(values.every(r => r.status === 200));
  const failing = createPublicResearchApi({ researcher: async () => { await gate; throw new Error('private upstream detail'); } });
  const failures = await Promise.all([failing(request('/api/research',{address:MINT})), failing(request('/api/research',{address:MINT}))]);
  assert.ok(failures.every(r => r.status === 503));
  assert.ok(!(await failures[0].text()).includes('private upstream detail'));
});

test('pool follow-ups require the returned mint, report and sampled pool identity', async () => {
  let calls = 0;
  const api = createPublicResearchApi({ researcher: report, inspector: async (address, addressPool) => { calls++; return poolObservation(address,addressPool,{data:pool(addressPool)}); } });
  assert.equal((await api(request('/api/pool',{address:MINT,poolAddress:POOL_A,reportId:'unknown'}))).status,409);
  const initial = await (await api(request('/api/research',{address:MINT}))).json();
  assert.equal((await api(request('/api/pool',{address:MINT,poolAddress:POOL_B,reportId:initial.report.id}))).status,409);
  assert.equal(calls,0);
  const checked = await (await api(request('/api/pool',{address:MINT,poolAddress:POOL_A,reportId:initial.report.id}))).json();
  assert.equal(checked.observation.address,MINT); assert.equal(checked.observation.poolAddress,POOL_A); assert.equal(checked.providerReads,1); assert.ok(!Object.hasOwn(checked.observation,'payload'));
  const cached = await (await api(request('/api/pool',{address:MINT,poolAddress:POOL_A,reportId:initial.report.id}))).json();
  assert.equal(cached.providerReads,0); assert.equal(calls,1);
});

test('public shared-read budget bounds failing queries and does not pretend an error is zero evidence', async () => {
  let calls = 0;
  const api = createPublicResearchApi({ researcher: async () => { calls++; throw new Error('unavailable'); } });
  for (let i=0;i<4;i++) assert.equal((await api(request('/api/research',{address:MINT}))).status,503);
  assert.equal((await api(request('/api/research',{address:MINT}))).status,429); assert.equal(calls,4);
});

test('pool filtering and numeric sorting preserve unknowns and never reorder the captured evidence', () => {
  const pools=[{name:'A / B',dex:'orca',address:POOL_A,liquidityUsd:null,volume24hUsd:20},{name:'C / B',dex:'raydium',address:POOL_B,liquidityUsd:0,volume24hUsd:4}];
  assert.equal(selectPools(pools,'','liquidity')[0].address,POOL_B);
  assert.equal(selectPools(pools,'','volume')[0].address,POOL_A);
  assert.equal(selectPools(pools,'RAYDIUM')[0].address,POOL_B);
  assert.equal(pools[0].liquidityUsd,null); assert.equal(pools[0].address,POOL_A);
});

test('browser in-process calls can supply their document origin while HTTP defaults stay strict', async () => {
  const make = () => new Request('https://mintlens.test/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({address:MINT}) });
  assert.equal((await createPublicResearchApi({researcher:report})(make())).status,403);
  assert.equal((await createPublicResearchApi({researcher:report,clientOrigin:'https://mintlens.test'})(make())).status,200);
  assert.equal((await createPublicResearchApi({researcher:report,clientOrigin:'https://foreign.test'})(make())).status,403);
});

test('a new lookup does not invalidate another browser’s unexpired returned sample', async()=>{
 let clock=Date.now(),calls=0;
 const api=createPublicResearchApi({now:()=>clock,researcher:report,inspector:async(address,poolAddress)=>{calls++;return poolObservation(address,poolAddress,{data:pool(poolAddress)});}});
 const first=await(await api(request('/api/research',{address:MINT}))).json();clock+=120001;
 const second=await(await api(request('/api/research',{address:MINT}))).json();assert.notEqual(first.report.id,second.report.id);
 assert.equal((await api(request('/api/pool',{address:MINT,poolAddress:POOL_A,reportId:first.report.id}))).status,200);assert.equal(calls,1);
 clock+=600001;assert.equal((await api(request('/api/pool',{address:MINT,poolAddress:POOL_A,reportId:first.report.id}))).status,409);
});

test('CoinGecko emblems bind included token identity and accept only fixed HTTPS image CDNs',()=>{
 const data=raw();const id=`solana_${MINT}`;
 data.pools.payload.included=[{type:'token',id,attributes:{address:MINT,symbol:'TOK',image_url:'https://coin-images.coingecko.com/coins/images/1/small/token.png'}},{type:'token',id:'solana_bad',attributes:{address:MINT,symbol:'INJECTED',image_url:'https://foreign.test/tracker'}}];
 const facts=normalize(MINT,data);const found=facts.pools.find(p=>p.baseToken?.address===MINT||p.quoteToken?.address===MINT);
 assert.ok(found);assert.match((found.baseToken?.address===MINT?found.baseToken:found.quoteToken).imageUrl,/coin-images.coingecko.com/);
 for(const url of ['https://coin-images.coingecko.com.foreign.test/a','http://coin-images.coingecko.com/a','https://user:secret@coin-images.coingecko.com/a','data:image/svg+xml,anything','https://foreign.test/image.png'])assert.equal(tokenImageUrl(url),null);
});

test('a different server instance loads the validated report binding without trusting client facts',async()=>{
 let clock=Date.now(),reads=0,researchReads=0;const stored=new Map();const sharedReportCache={match:async req=>stored.get(req.url)?.clone(),put:async(req,res)=>stored.set(req.url,res.clone())};
 const make=()=>createPublicResearchApi({now:()=>clock,sharedReportCache,researcher:async address=>{researchReads++;return report(address);},inspector:async(address,poolAddress)=>{reads++;return poolObservation(address,poolAddress,{data:pool(poolAddress)});}});
 const initial=await(await make()(request('/api/research',{address:MINT}))).json();const api=make();const args={address:MINT,poolAddress:POOL_A,reportId:initial.report.id};
 assert.equal((await api(request('/api/pool',args))).status,200);assert.equal(reads,1);assert.equal(researchReads,1);
 assert.equal((await make()(request('/api/pool',{...args,poolAddress:POOL_B}))).status,409);assert.equal(reads,1);
 assert.equal((await make()(request('/api/pool',{...args,reportId:'made-up'}))).status,409);assert.equal(reads,1);
 clock+=600001;assert.equal((await make()(request('/api/pool',args))).status,409);assert.equal(reads,1);
});
