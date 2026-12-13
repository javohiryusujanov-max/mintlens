import {writeFile,mkdir} from 'node:fs/promises';
import {MIGRATION_EXAMPLE as example} from '../web/explorer.js';
import {verifyTransaction} from '../src/solana-verification.mjs';
import {sha256} from '../worker/core.mjs';
for(const endpoint of ['https://solana-rpc.publicnode.com','https://api.mainnet-beta.solana.com']){
 try{
 const request={jsonrpc:'2.0',id:1,method:'getTransaction',params:[example.signature,{encoding:'json',commitment:'finalized',maxSupportedTransactionVersion:0}]};
 const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),redirect:'manual',signal:AbortSignal.timeout(18000)});
 if(!r.ok){console.log(JSON.stringify({endpoint,http:r.status}));await r.body?.cancel();continue;}
 const payload=await r.json(),capturedAt=new Date().toISOString();
 const source={provider:endpoint.includes('publicnode')?'PublicNode':'Solana public RPC',endpoint:endpoint+' · getTransaction (finalized, json, version <= 0)',url:'https://explorer.solana.com/tx/'+example.signature,capturedAt,httpStatus:r.status};
 const verified=await verifyTransaction({reference:{kind:'migration',mint:example.mint,signature:example.signature,poolAddress:example.destinationPool},response:{payload,capturedAt,source},sourceId:'R2'});
 if(!verified.transactionSucceeded||!verified.instructionVerified)throw Error('No matching finalized migration');
 const receipt={schemaVersion:1,kind:'finalized_migration_rpc_receipt',mint:example.mint,signature:example.signature,destinationPool:example.destinationPool,commitment:'finalized',capturedAt,source,payloadSha256:await sha256(payload),payload};
 await mkdir('.local',{recursive:true});
 await writeFile('.local/migration-finalized-capture.json',JSON.stringify(receipt,null,2));
 console.log(JSON.stringify({http:r.status,capturedAt,slot:verified.slot,blockTime:verified.blockTime,verified:verified.instructionVerified,payloadSha256:receipt.payloadSha256,bytes:JSON.stringify(receipt).length}));process.exit(0);
 }catch(e){console.log(JSON.stringify({endpoint,error:e.message}));}
}
process.exitCode=1;
