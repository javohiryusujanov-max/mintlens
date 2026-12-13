import test from 'node:test';
import assert from 'node:assert/strict';
import receipt from '../evidence/capabilities/migration-finalized-rpc-receipt.json' with { type: 'json' };
import { verifyMigrationReceipt } from '../worker/migration-receipt.mjs';
import { sha256 } from '../worker/core.mjs';
import { createPublicResearchApi } from '../worker/public-api.mjs';
import { migrationStatus, MIGRATION_EXAMPLE } from '../web/explorer.js';
const clock=Date.parse(receipt.capturedAt)+60000;
const read=(address,signature)=>verifyMigrationReceipt(receipt,address,signature,clock);
const request=(path,body)=>new Request('https://mintlens.test'+path,{method:'POST',headers:{Origin:'https://mintlens.test','Content-Type':'application/json'},body:JSON.stringify(body)});
const researcher=async address=>({id:'synthetic-lookup',mode:'live',completedAt:new Date(clock).toISOString(),facts:{address,pools:[{address:receipt.destinationPool,dex:'pumpswap'}]},sources:[],coverage:{available:1}});
const start=async api=>{const body=await(await api(request('/api/research',{address:receipt.mint}))).json();return{address:receipt.mint,reportId:body.report.id,signature:receipt.signature};};

test('the shipped historical receipt re-hashes and decodes the actual finalized migration without network reads',async()=>{
 const result=await read(receipt.mint,receipt.signature);
 assert.equal(result.instructionVerified,true);assert.equal(result.transactionSucceeded,true);assert.equal(result.commitment,'finalized');
 assert.equal(result.source.sha256,receipt.payloadSha256);assert.equal(result.source.capturedAt,receipt.capturedAt);assert.equal(result.instructions[0].poolAddress,receipt.destinationPool);
 assert.equal(result.verificationBasis,'cached_finalized_rpc_receipt');assert.match(migrationStatus({verification:result}).note,/cached finalized RPC receipt/);
});
test('cached receipt cannot promote tampered bytes, failed execution, another mint/signature/pool or future captures',async()=>{
 const changed=structuredClone(receipt);changed.payload.result.slot++;
 assert.equal(await verifyMigrationReceipt(changed,receipt.mint,receipt.signature,clock),null);
 changed.payloadSha256=await sha256(changed.payload);changed.payload.result.meta.err={InstructionError:[0,'Custom']};changed.payloadSha256=await sha256(changed.payload);
 assert.equal(await verifyMigrationReceipt(changed,receipt.mint,receipt.signature,clock),null);
 assert.equal(await read('So11111111111111111111111111111111111111112',receipt.signature),null);
 assert.equal(await read(receipt.mint,'1'.repeat(64)),null);
 const wrongPool={...receipt,destinationPool:'So11111111111111111111111111111111111111112'};
 assert.equal(await verifyMigrationReceipt(wrongPool,receipt.mint,receipt.signature,clock),null);
 assert.equal(await verifyMigrationReceipt(receipt,receipt.mint,receipt.signature,Date.parse(receipt.capturedAt)-1),null);
 assert.equal(await verifyMigrationReceipt({...receipt,commitment:'confirmed'},receipt.mint,receipt.signature,clock),null);
 assert.equal(await verifyMigrationReceipt({...receipt,source:{...receipt.source,endpoint:'https://private.test/?api-key=DO-NOT-EXPOSE'}},receipt.mint,receipt.signature,clock),null);
});
test('one-click preset returns genuine historical evidence on a cold server even when every live RPC is down',async()=>{
 let calls=0;const make=()=>createPublicResearchApi({now:()=>clock,researcher,historicalMigrationReader:read,forensicReaders:{verifyMigration:async()=>{calls++;throw Error('RPC offline');}}});
 for(let i=0;i<3;i++){const api=make(),args=await start(api),response=await api(request('/api/migration-reference',args));assert.equal(response.status,200);const body=await response.json();assert.equal(body.result.instructionVerified,true);assert.equal(body.cached,true);assert.equal(body.providerReads,0);assert.equal(body.result.source.capturedAt,receipt.capturedAt);}
 assert.equal(calls,0);
});
test('explicit live recheck spends bounded reads and an outage retains the original dated proof',async()=>{
 let calls=0;const api=createPublicResearchApi({now:()=>clock,researcher,historicalMigrationReader:read,forensicReaders:{verifyMigration:async()=>{calls++;return{signature:receipt.signature,status:'unavailable',instructionVerified:false,transportAttempts:[{status:'unavailable'},{status:'unavailable'}]};}}});
 const args=await start(api),body=await(await api(request('/api/migration-reference-live',args))).json();
 assert.equal(calls,1);assert.equal(body.providerReads,2);assert.equal(body.cached,true);assert.equal(body.result.instructionVerified,true);assert.equal(body.result.liveCheck.status,'unavailable');assert.equal(body.result.source.capturedAt,receipt.capturedAt);assert.match(migrationStatus({verification:body.result}).note,/Latest live recheck: unavailable/);
});
test('a contradictory live transaction suppresses green and remains a conflict on a different server instance',async()=>{
 const store=new Map(),sharedMigrationCache={match:async req=>store.get(req.url)?.clone(),put:async(req,res)=>store.set(req.url,res.clone())};
 const make=()=>createPublicResearchApi({now:()=>clock,researcher,historicalMigrationReader:read,sharedMigrationCache,forensicReaders:{verifyMigration:async()=>({signature:receipt.signature,status:'transaction_failed',transactionSucceeded:false,instructionVerified:false})}});
 let api=make(),args=await start(api),body=await(await api(request('/api/migration-reference-live',args))).json();assert.equal(body.result.instructionVerified,false);assert.equal(body.result.historicalReceiptConflict,true);
 api=make();args=await start(api);body=await(await api(request('/api/migration-reference',args))).json();assert.equal(body.result.instructionVerified,false);assert.equal(body.result.historicalReceiptConflict,true);
});
test('positive live responses must still match the exact signature, mint and saved destination',async()=>{
 const historical=await read(receipt.mint,receipt.signature);
 const api=createPublicResearchApi({now:()=>clock,researcher,historicalMigrationReader:read,forensicReaders:{verifyMigration:async()=>({...historical,instructions:[{mint:'So11111111111111111111111111111111111111112',poolAddress:receipt.destinationPool}]})}});
 const body=await(await api(request('/api/migration-reference-live',await start(api)))).json();assert.equal(body.result.instructionVerified,false);assert.equal(body.result.status,'identity_mismatch');
});
test('a current pool-sample gap does not erase an independently decoded finalized historical operation',async()=>{
 const api=createPublicResearchApi({now:()=>clock,researcher:async address=>({...await researcher(address),facts:{address,pools:[]}}),historicalMigrationReader:read});
 const body=await(await api(request('/api/migration-reference',await start(api)))).json();assert.equal(body.result.instructionVerified,true);assert.equal(body.providerReads,0);
});

test('the one-click preset and its captured finalized receipt cannot silently drift apart',()=>{
 assert.equal(MIGRATION_EXAMPLE.mint,receipt.mint);assert.equal(MIGRATION_EXAMPLE.signature,receipt.signature);assert.equal(MIGRATION_EXAMPLE.destinationPool,receipt.destinationPool);
});
