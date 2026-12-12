import test from 'node:test';
import assert from 'node:assert/strict';
import {KeylessOnchainClient} from '../worker/keyless-rest.mjs';
import {CoinGeckoClient} from '../worker/core.mjs';
import {MINT,POOL_A,raw,pool} from './fixtures.mjs';

test('keyless REST uses only fixed public routes, no credentials and correct pool query scope',async()=>{
  const paths=[]; const fixture=raw();
  const client=new KeylessOnchainClient(async(url,init)=>{
    const parsed=new URL(url); paths.push(parsed);
    assert.equal(parsed.origin,'https://api.geckoterminal.com'); assert.equal(init.redirect,'manual'); assert.deepEqual(init.headers,{accept:'application/json'});
    const key=parsed.pathname.endsWith('/info')?'info':parsed.pathname.endsWith('/pools')?'pools':'market';
    return Response.json(parsed.pathname.includes('/pools/')?{data:pool(POOL_A)}:fixture[key].payload);
  });
  const result=await client.collect(MINT);assert.ok(Object.values(result).every(s=>s.status==='ok'));
  const checked=await client.inspect(MINT,POOL_A); assert.equal(checked.poolAddress,POOL_A);assert.match(checked.source.endpoint,/^\/api\/v2\//);
  assert.equal(paths.find(p=>p.pathname.endsWith('/pools')).searchParams.get('page'),'1'); assert.equal(paths.at(-1).searchParams.has('page'),false);
  await assert.rejects(client.get('/arbitrary'),/Unsupported/);
});
test('keyless REST keeps missing sources unavailable and rejects a wrong pool identity',async()=>{
  const failing=new KeylessOnchainClient(async()=>new Response('',{status:429}));
  assert.ok(Object.values(await failing.collect(MINT)).every(s=>s.status==='unavailable'));
  const wrong=new KeylessOnchainClient(async()=>Response.json({data:pool('11111111111111111111111111111111')}));
  await assert.rejects(wrong.inspect(MINT,POOL_A),/does not match/);
});
test('MCP transport preserves the native global fetch receiver on Worker runtimes',async t=>{
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
  globalThis.fetch=async function(_url,init){assert.equal(this,globalThis); const m=JSON.parse(init.body);return Response.json({jsonrpc:'2.0',id:m.id,result:{ok:true}});};
  assert.deepEqual(await new CoinGeckoClient().request('ping',{}),{ok:true});
});
