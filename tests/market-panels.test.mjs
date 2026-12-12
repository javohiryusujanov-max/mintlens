import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCandles, normalizeQuote, createMarketPanels, USDC, WSOL } from '../worker/market-panels.mjs';
import { createServerApi } from '../worker/server-api.mjs';
import { MINT, raw } from './fixtures.mjs';
const candlePayload = rows => ({ meta: { base: { address: MINT }, quote: { address: USDC } }, data: { attributes: { ohlcv_list: rows } } });
test('candle normalization binds mint, validates OHLC ranges and retains missing intervals', () => {
 const payload = candlePayload([[3600,2,3,1,2,4],[0,1,2,1,2,0]]);
 assert.deepEqual(normalizeCandles(MINT,payload,7200000).map(c=>c.time),[0,3600]);
 assert.throws(()=>normalizeCandles(WSOL,payload),/identity/);
 assert.throws(()=>normalizeCandles(MINT,candlePayload([[0,5,2,1,2,4]])),/range/);
 assert.throws(()=>normalizeCandles(MINT,candlePayload([[0,1,2,1,2,4],[0,1,2,1,2,4]])),/range/);
 assert.throws(()=>normalizeCandles(MINT,candlePayload([[9999999999,1,2,1,2,4]])),/range/);
});
test('quote units distinguish fraction, percentage, execution price and spot deviation', () => {
 const args={inputMint:USDC,outputMint:MINT,amount:'100000000',decimals:9,inputPrice:0.99,spotPrice:2};
 const payload={inputMint:USDC,outputMint:MINT,inAmount:'100000000',outAmount:'50000000000',priceImpactPct:'0.01',priceImpact:1,feeBps:5};
 const result=normalizeQuote(payload,args);
 assert.equal(result.impactPct,1);assert.equal(result.executionPriceUsd,1.98);assert.ok(Math.abs(result.differenceVsSpotPct+1)<0.00001);
 assert.equal(result.inputValueUsd,99);
 assert.throws(()=>normalizeQuote({...payload,priceImpact:0.01},args),/Conflicting/);
 assert.throws(()=>normalizeQuote({...payload,outAmount:'0'},args),/output/);
 assert.throws(()=>normalizeQuote({...payload,inAmount:'999'},args),/identity/);
});
test('quote ladder spaces keyless reads, never supplies taker, and strips transaction data', async () => {
 let clock=1000000;const calls=[];const api=createMarketPanels({now:()=>clock,sleep:async ms=>{clock+=ms;},client:{get:async()=>({data:{attributes:{address:MINT === USDC ? WSOL : USDC,price_usd:'1'}}})},fetcher:async(url,init)=>{
  const u=new URL(url);calls.push(clock);assert.equal(u.origin,'https://api.jup.ag');assert.equal(u.pathname,'/swap/v2/order');assert.equal(u.searchParams.has('taker'),false);assert.equal(init.redirect,'manual');
  return Response.json({inputMint:MINT === USDC ? WSOL : USDC,outputMint:MINT,inAmount:u.searchParams.get('amount'),outAmount:'1000000000',priceImpactPct:'0.001',transaction:'PRIVATE_TX_DATA'});
 }});
 const result=await api.quotes({facts:{address:MINT,decimals:6,priceUsd:1},completedAt:'2026-12-12T00:00:00Z'});
 assert.equal(result.rows.length,4);assert.ok(calls.slice(1).every((t,i)=>t-calls[i]>=2100));assert.ok(!JSON.stringify(result).includes('PRIVATE_TX_DATA'));
});
test('history endpoint requires a recent report and a returned pool before any extra read', async () => {
 const fixture=raw();let chartReads=0;
 const api=createServerApi({}, {fetcher:async(url)=>{if(url.includes('/ohlcv/')){chartReads++;return Response.json(candlePayload([]));}return Response.json(fixture[url.includes('/info')?'info':url.includes('/pools')?'pools':'market'].payload);}});
 const request=(path,body)=>new Request('https://mintlens.test'+path,{method:'POST',headers:{Origin:'https://mintlens.test','Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await api(request('/api/history',{address:MINT,poolAddress:WSOL,reportId:'x'}))).status,409);
 const report=await(await api(request('/api/research',{address:MINT}))).json();
 assert.equal((await api(request('/api/history',{address:MINT,poolAddress:WSOL,reportId:report.report.id}))).status,409);assert.equal(chartReads,0);
});
