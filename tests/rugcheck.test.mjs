import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRugCheck, createRugCheckReader } from '../worker/rugcheck.mjs';
import { createPublicResearchApi } from '../worker/public-api.mjs';
import { research } from '../worker/core.mjs';
import { MINT, OTHER_MINT, POOL_A, POOL_B, raw } from './fixtures.mjs';
const fixture = () => ({mint:MINT,token:{mintAuthority:null},creator:OTHER_MINT,creatorBalance:0,graphInsidersDetected:0,detectedAt:'2026-01-01T00:00:00Z',risks:[{name:'Insider concentration',level:'warn',description:'Provider finding'}],topHolders:[{address:OTHER_MINT,owner:POOL_A,pct:80,insider:true},{address:POOL_A,pct:10,insider:false}],markets:[{pubkey:POOL_A,mintA:MINT,mintB:OTHER_MINT,lp:{baseMint:MINT,quoteMint:OTHER_MINT,lpLockedPct:100,currentSupply:0}},{pubkey:POOL_B,mintA:POOL_A,mintB:OTHER_MINT,lp:{lpLockedPct:100}}]});
test('RugCheck binds mint and pool, preserves zero readings, and separates account concentration from LP burn', async()=>{
 const result=await normalizeRugCheck(MINT,fixture(),{capturedAt:'2026-12-12T00:00:00Z'});
 assert.equal(result.markets.length,1);assert.equal(result.markets[0].lockedPct,100);assert.equal(result.markets[0].burnedPct,null);assert.equal(result.top10AccountSharePct,90);assert.equal(result.creatorBalanceRaw,'0');assert.equal(result.graphInsidersDetected,0);assert.equal(result.insiderNetworksReturned,null);assert.equal(result.reportUpdatedAt,null);assert.equal(result.creatorInsiderFlags.length,1);assert.equal(result.holderAccounts[0].owner,POOL_A);
 await assert.rejects(normalizeRugCheck(OTHER_MINT,fixture(),{}),/identity/);
});
test('missing, duplicate and conflicting holder rows do not become zero concentration or a clean report',async()=>{
 const p=fixture();delete p.topHolders;delete p.risks;const missing=await normalizeRugCheck(MINT,p,{});assert.equal(missing.top10AccountSharePct,null);assert.equal(missing.riskCoverage,'unavailable');
 p.topHolders=[{address:OTHER_MINT,pct:80},{address:OTHER_MINT,pct:10}];assert.equal((await normalizeRugCheck(MINT,p,{})).top10AccountSharePct,null);
 p.topHolders=[{address:OTHER_MINT,pct:80},{address:POOL_A,pct:30}];assert.equal((await normalizeRugCheck(MINT,p,{})).top10AccountSharePct,null);
 p.markets[0].lp.lpLockedPct=101;assert.equal((await normalizeRugCheck(MINT,p,{})).markets[0].lockedPct,null);
});
test('reader uses only fixed keyless GET, rejects redirects/malformed reports and caps body size',async()=>{
 let calls=0;const read=createRugCheckReader({fetcher:async(url,init)=>{calls++;assert.equal(url,`https://api.rugcheck.xyz/v1/tokens/${MINT}/report`);assert.equal(init.method,undefined);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');assert.deepEqual(init.headers,{accept:'application/json'});return Response.json(fixture());}});
 assert.equal((await read(MINT)).status,'available');assert.equal(calls,1);
 await assert.rejects(read('https://foreign.test'));
 for(const response of [new Response(null,{status:302}),new Response(null,{status:429}),Response.json({mint:OTHER_MINT,token:{}}),new Response('x'.repeat(2000001))]){const r=await createRugCheckReader({fetcher:async()=>response})(MINT);assert.equal(r.status,'unavailable');}
});
test('RugCheck route rejects unbound reports, caches reads and labels a same-mint rate-limit fallback',async()=>{
 let clock=Date.now(),calls=0,fail=false,status=429;
 const api=createPublicResearchApi({now:()=>clock,researcher:address=>research(address,{mode:'live',collector:async()=>raw()}),rugcheckReader:async address=>{calls++;return fail?{address,status:'unavailable',source:{httpStatus:status}}:normalizeRugCheck(address,fixture(),{capturedAt:new Date(clock).toISOString()});}});
 const request=body=>new Request('https://mintlens.test/api/rugcheck',{method:'POST',headers:{Origin:'https://mintlens.test','Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await api(request({address:MINT,reportId:'wrong'}))).status,409);assert.equal(calls,0);
 const r=await api(new Request('https://mintlens.test/api/research',{method:'POST',headers:{Origin:'https://mintlens.test','Content-Type':'application/json'},body:JSON.stringify({address:MINT})}));const report=(await r.json()).report;
 const args={address:MINT,reportId:report.id};const first=await(await api(request(args))).json();assert.equal(first.result.status,'available');await api(request(args));assert.equal(calls,1);
 clock+=300001;fail=true;const fallback=await(await api(request(args))).json();assert.equal(fallback.stale,true);assert.equal(fallback.reason,'rate_limit');assert.equal(fallback.result.source.capturedAt,first.result.source.capturedAt);assert.equal(calls,2);
 const repeated=await(await api(request(args))).json();assert.equal(repeated.reason,'rate_limit');assert.equal(calls,2);
 clock+=30001;status=503;const outage=await(await api(request(args))).json();assert.equal(outage.reason,'upstream_unavailable');const outageCached=await(await api(request(args))).json();assert.equal(outageCached.reason,'upstream_unavailable');assert.equal(calls,3);
 assert.equal((await api(request({address:OTHER_MINT,reportId:report.id}))).status,409);
});

test('optional null or absent RugCheck sections preserve valid fields without relaxing mint identity', async()=>{
 const p=fixture();delete p.token;p.markets=null;p.topHolders=null;
 const result=await normalizeRugCheck(MINT,p,{});
 assert.equal(result.status,'available');assert.equal(result.risks.length,1);assert.equal(result.top10AccountSharePct,null);assert.deepEqual(result.markets,[]);
 await assert.rejects(normalizeRugCheck(OTHER_MINT,p,{}),/identity/);
 await assert.rejects(normalizeRugCheck(MINT,{mint:MINT},{}),/recognized/);
});
test('RugCheck diagnostics distinguish HTTP throttling, malformed JSON and identity rejection',async()=>{
 for(const [response,expected] of [[new Response('no',{status:429,headers:{'retry-after':'60'}}),'http'],[new Response('{broken',{status:200}),'invalid_json'],[Response.json({mint:OTHER_MINT,risks:[] }),'identity_mismatch']]){
  const result=await createRugCheckReader({fetcher:async()=>response})(MINT);
  assert.equal(result.status,'unavailable');if(expected==='http'){assert.equal(result.source.httpStatus,429);assert.equal(result.retryAfterSeconds,60);}else assert.equal(result.failure,expected);
 }
});
test('five-minute RugCheck cache survives a new API instance and failures back off without repeated reads',async()=>{
 let clock=Date.now(),calls=0,fail=false;const saved=new Map();
 const sharedRugCache={match:async req=>saved.get(req.url)?.clone(),put:async(req,res)=>saved.set(req.url,res.clone())};
 const make=()=>createPublicResearchApi({now:()=>clock,sharedRugCache,researcher:address=>research(address,{mode:'live',collector:async()=>raw()}),rugcheckReader:async address=>{calls++;return fail?{address,status:'unavailable',source:{httpStatus:429},retryAfterSeconds:45}:normalizeRugCheck(address,fixture(),{capturedAt:new Date(clock).toISOString()});}});
 const req=(path,body)=>new Request('https://mintlens.test'+path,{method:'POST',headers:{Origin:'https://mintlens.test','Content-Type':'application/json'},body:JSON.stringify(body)});
 let api=make();const lookup=async()=>{const body=await(await api(req('/api/research',{address:MINT}))).json();return{address:MINT,reportId:body.report.id};};
 let args=await lookup();const first=await(await api(req('/api/rugcheck',args))).json();clock+=240000;
 api=make();args=await lookup();assert.equal((await(await api(req('/api/rugcheck',args))).json()).cached,true);assert.equal(calls,1);
 clock+=60001;fail=true;const failed=await(await api(req('/api/rugcheck',args))).json();assert.equal(failed.stale,true);assert.equal(Date.parse(failed.retryAt)-clock,45000);assert.equal(failed.result.source.capturedAt,first.result.source.capturedAt);
 clock+=44000;await api(req('/api/rugcheck',args));assert.equal(calls,2);
 clock+=1001;const secondFailure=await(await api(req('/api/rugcheck',args))).json();assert.equal(Date.parse(secondFailure.retryAt)-clock,60000);
 await api(req('/api/rugcheck',args));assert.equal(calls,3);
});
