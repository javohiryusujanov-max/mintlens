import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeLivePrice,createLivePriceBridge} from '../worker/live-price.mjs';
import {readLivePrice,livePriceEvent,livePriceFresh} from '../web/live-price.js';
import {createPublicResearchApi} from '../worker/public-api.mjs';
import {research} from '../worker/core.mjs';import {MINT,POOL_B,raw} from './fixtures.mjs';
const now=Date.parse('2026-12-14T14:00:00Z'),key='CG-synthetic-test-key-123456789';
const frame=(changes={})=>({c:'G1',n:'solana',ta:MINT,p:1.25,t:now/1000,pa:POOL_B,...changes});
class Socket extends EventTarget{sent=[];closed=0;send(s){this.sent.push(JSON.parse(s));}open(){this.dispatchEvent(new Event('open'));}message(s){this.dispatchEvent(new MessageEvent('message',{data:typeof s==='string'?s:JSON.stringify(s)}));}close(){this.closed++;}}
const identifier=JSON.stringify({channel:'OnchainSimpleTokenPrice'});
const configured=options=>{const sockets=[],timers=[];const bridge=createLivePriceBridge({key,now:()=>now,socketFactory:url=>{assert.equal(new URL(url).origin,'wss://stream.coingecko.com');const s=new Socket();sockets.push(s);return s;},setTimer:fn=>{timers.push(fn);return timers.length;},clearTimer:()=>{},...options});return{bridge,sockets,timers};};
const subscribe=s=>{s.open();s.message({type:'confirm_subscription',identifier});};

test('live price normalization requires exact mint/network, finite price and a plausible provider time',()=>{
 assert.equal(normalizeLivePrice(frame(),MINT,now).priceUsd,1.25);
 for(const patch of [{ta:POOL_B},{n:'ethereum'},{p:null},{p:NaN},{p:0},{t:now/1000+100},{t:now/1000-301},{t:1.5}])assert.equal(normalizeLivePrice(frame(patch),MINT,now),null);
 assert.equal(normalizeLivePrice(frame({pa:'untrusted'}),MINT,now).poolAddress,null);
});
test('stream auth stays on the fixed provider host and outbound data excludes raw fields and secrets',async()=>{
 let endpoint;const s=new Socket();const {bridge}=configured({socketFactory:url=>{endpoint=new URL(url);return s;},maxUpdates:1});const response=bridge.open(MINT);
 subscribe(s);await new Promise(r=>setImmediate(r));
 assert.equal(endpoint.hostname,'stream.coingecko.com');assert.equal(endpoint.searchParams.get('x_cg_pro_api_key'),key);assert.deepEqual(JSON.parse(s.sent[1].data)['network_id:token_addresses'],['solana:'+MINT]);
 s.message(frame({unknownPrivateField:key,uuid:'DO-NOT-RETURN'}));const text=await response.text();
 assert.doesNotMatch(text,/CG-synthetic|DO-NOT-RETURN|unknownPrivateField|x_cg_pro_api_key/);
 const rows=text.trim().split('\n').map(JSON.parse),price=rows.find(r=>r.kind==='price');assert.equal(price.address,MINT);assert.match(price.source.sha256,/^[a-f0-9]{64}$/);assert.equal(rows.at(-1).status,'update_limit');assert.equal(s.closed,1);
});
test('foreign, duplicate and future stream frames cannot become new prices',async()=>{
 const {bridge,sockets,timers}=configured();const response=bridge.open(MINT);subscribe(sockets[0]);await new Promise(r=>setImmediate(r));
 sockets[0].message(frame({ta:POOL_B}));sockets[0].message(frame());sockets[0].message(frame());sockets[0].message(frame({t:now/1000+100}));await new Promise(r=>setTimeout(r,10));timers[0]();
 const rows=(await response.text()).trim().split('\n').map(JSON.parse);assert.equal(rows.filter(r=>r.kind==='price').length,1);assert.equal(rows.at(-1).status,'window_complete');
});
test('watch windows end without inventing a price and transport errors do not echo exceptions',async()=>{
 const {bridge,timers}=configured();const response=bridge.open(MINT);timers[0]();const rows=(await response.text()).trim().split('\n').map(JSON.parse);assert.equal(rows.at(-1).status,'no_matching_update');assert.ok(rows.every(r=>r.kind!=='price'));
 const broken=configured({socketFactory:()=>{throw Error(key);}}).bridge;assert.doesNotMatch(await broken.open(MINT).text(),/CG-synthetic/);
});
test('cancelled consumers close upstream sockets and stream start limits are enforced',async()=>{
 const {bridge,sockets}=configured();const a=bridge.open(MINT),b=bridge.open(MINT);assert.equal(bridge.open(MINT).status,429);await a.body.cancel();await b.body.cancel();assert.equal(sockets[0].closed,1);assert.equal(sockets[1].closed,1);assert.equal(bridge.open(MINT).status,429);
 assert.equal(createLivePriceBridge().open(MINT).status,503);
});
test('oversized messages close the watch without publishing unchecked payloads',async()=>{
 const {bridge,sockets}=configured();const response=bridge.open(MINT);sockets[0].message('x'.repeat(50001));const text=await response.text();assert.match(text,/message_limit/);assert.ok(text.length<1000);
});
const publicPrice={kind:'price',address:MINT,network:'solana',priceUsd:1.25,providerUpdatedAt:new Date(now).toISOString(),receivedAt:new Date(now).toISOString(),source:{provider:'CoinGecko',channel:'OnchainSimpleTokenPrice',sha256:'a'.repeat(64)}};
test('a new connection or newly received stale provider price does not appear fresh',()=>{
 assert.equal(livePriceFresh(null,now),false);assert.equal(livePriceFresh(publicPrice,now),true);
 assert.equal(livePriceFresh({...publicPrice,providerUpdatedAt:new Date(now-16000).toISOString()},now),false);
 assert.equal(livePriceFresh({...publicPrice,receivedAt:new Date(now-16000).toISOString()},now),false);
 assert.equal(livePriceFresh({...publicPrice,providerUpdatedAt:'invalid'},now),false);
 assert.equal(livePriceFresh({...publicPrice,providerUpdatedAt:new Date(now+31000).toISOString()},now),false);
});
test('browser parser accepts split chunks and validates every received update identity and receipt',async()=>{
 const bytes=new TextEncoder().encode(JSON.stringify(publicPrice)+'\n'+JSON.stringify({kind:'ended',status:'window_complete'})+'\n');const events=[];
 await readLivePrice(new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.slice(i,i+7));c.close();}}),{headers:{'content-type':'application/x-ndjson'}}),MINT,e=>events.push(e));assert.equal(events[0].priceUsd,1.25);assert.equal(events.at(-1).kind,'ended');
 assert.equal(livePriceEvent({...publicPrice,address:POOL_B},MINT),null);assert.equal(livePriceEvent({...publicPrice,source:{...publicPrice.source,sha256:'wrong'}},MINT),null);
});
test('browser parser reports rate limits, malformed input and missing termination without fake success',async()=>{
 await assert.rejects(readLivePrice(new Response('',{status:429}),MINT,()=>{}),/capacity/);
 for(const body of ['bad\n',JSON.stringify({...publicPrice,address:POOL_B})+'\n',JSON.stringify(publicPrice)+'\n'])await assert.rejects(readLivePrice(new Response(body,{headers:{'content-type':'application/x-ndjson'}}),MINT,()=>{}),/invalid|identity|without/);
});
test('public live watch requires a same-origin POST and a recent exact-mint report binding',async()=>{
 let opens=0;const api=createPublicResearchApi({researcher:address=>research(address,{mode:'live',collector:async()=>raw()}),livePriceStream:{open(address){opens++;return Response.json({address});}}});
 const request=(path,args,origin='https://mintlens.test')=>new Request('https://mintlens.test'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(args)});
 assert.equal((await api(request('/api/live-price',{address:MINT,reportId:'missing'}))).status,409);
 const data=await (await api(request('/api/research',{address:MINT}))).json();assert.equal(data.capabilities.livePrice,true);
 assert.equal((await api(request('/api/live-price',{address:MINT,reportId:data.report.id},'https://elsewhere.test'))).status,403);
 assert.equal((await api(request('/api/live-price',{address:POOL_B,reportId:data.report.id}))).status,409);
 assert.equal((await api(request('/api/live-price',{address:MINT,reportId:data.report.id,url:'wss://elsewhere.test'}))).status,400);
 assert.equal((await api(request('/api/live-price',{address:MINT,reportId:data.report.id}))).status,200);assert.equal(opens,1);
});
