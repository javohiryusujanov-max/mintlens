import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, mkdtemp, cp, mkdir, writeFile, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createWorkspaceApi, recordedRequest, validateRecording } from '../web/api.js';
import { buildDemo } from '../src/demo-build.mjs';
const projectRoot = fileURLToPath(new URL('..',import.meta.url));
const fixture = async () => JSON.parse(await readFile(join(projectRoot,'demo','recording.json'),'utf8'));

test('curated recordings are dated, grounded in their available source references and marked replay', async () => {
  const value = validateRecording(await fixture());
  assert.equal(Object.keys(value.investigations).length,3);
  const checked=Object.values(value.investigations).find(run=>run.transactionChecks?.length);
  assert.equal(checked.transactionChecks[0].status,'not_found');
  assert.equal(checked.transactionChecks[0].report.instructionVerified,false);
  assert.ok(!checked.facts.some(fact=>fact.id==='R1.matching_instruction_count'));
  assert.equal(checked.result.finding,'removal_events_observed');
  assert.equal(checked.result.cause,'unresolved');
  assert.equal(value.workspace.incidents.incidents[0].mode,'replay');
  const id = value.workspace.investigations[0].id;
  const view = recordedRequest(value,`/api/investigations/${id}`);
  assert.equal(view.originalMode,'live'); assert.equal(view.mode,'replay');
  view.result.finding='changed_in_browser';
  assert.notEqual(recordedRequest(value,`/api/investigations/${id}`).result.finding,'changed_in_browser');
  assert.throws(()=>recordedRequest(value,'/api/workspace',{status:'resolved'}),/read-only/);
  assert.throws(()=>recordedRequest(value,'/.env'),/not included/);
});

test('recorded browsing fetches only one local file and never forwards a mutation or credential', async () => {
  let calls=0; const value=await fixture();
  const api=createWorkspaceApi({recorded:true,getToken:()=>{throw new Error('A recording must not request a session token');},fetcher:async(path,options)=>{
    calls++; assert.equal(path,'/recording.json'); assert.equal(options,undefined); return Response.json(value);
  }});
  const workspace=await api('/api/workspace'); await api(`/api/investigations/${workspace.investigations[0].id}`); await api('/api/workspace');
  await assert.rejects(api('/api/incidents/anything/review',{status:'resolved'}),/read-only/);
  assert.equal(calls,1);
});

test('a failed recording load can be retried and cannot silently become live mode', async () => {
  let calls=0; const value=await fixture();
  const api=createWorkspaceApi({recorded:true,fetcher:async path=>{assert.equal(path,'/recording.json');calls++;return calls===1?new Response('',{status:503}):Response.json(value);}});
  await assert.rejects(api('/api/workspace'),/could not load/);
  assert.equal((await api('/api/workspace')).demo.kind,'recorded'); assert.equal(calls,2);
});

test('static build includes only approved browser assets, a curated recording and its memos', async t => {
  const root=await mkdtemp(join(tmpdir(),'mintlens-demo-build-'));t.after(()=>rm(root,{recursive:true,force:true}));
  await cp(join(projectRoot,'web'),join(root,'web'),{recursive:true}); await cp(join(projectRoot,'demo'),join(root,'demo'),{recursive:true}); await cp(join(projectRoot,'worker'),join(root,'worker'),{recursive:true});
  await mkdir(join(root,'src'));
  for (const name of ['liquidity-events.mjs','promotion-context.mjs','migration-observer.mjs','solana-verification.mjs','raydium-verification.mjs']) await cp(join(projectRoot,'src',name),join(root,'src',name));
  await writeFile(join(root,'.env'),'SYNTHETIC_PRIVATE_CANARY=do-not-package'); await mkdir(join(root,'.local'));await writeFile(join(root,'.local','private.json'),'private canary');
  const built=await buildDemo({root});
  assert.deepEqual((await readdir(built.output)).sort(),['about.html','api.js','chart-LICENSE.txt','chart-NOTICE.txt','chart-vendor.js','app.js','core.mjs','explorer.js','index.html','keyless-rest.mjs','liquidity-events.mjs','live-price.js','mark.svg', 'market-charts.js','memos','migration-observer.mjs','promotion-context.mjs','public-api.mjs','public-forensics.mjs','raydium-verification.mjs','recording.json','solana-verification.mjs','styles.css'].sort());
  assert.match(await readFile(join(built.output,'index.html'),'utf8'),/mintlens-mode" content="recorded/);
  await assert.rejects(access(join(built.output,'.env')));await assert.rejects(access(join(built.output,'.local')));
  const value=await fixture(); value.investigations[value.workspace.investigations[0].id].result.memoUrl='../../.env';
  await writeFile(join(root,'demo','recording.json'),JSON.stringify(value));
  await assert.rejects(buildDemo({root}),/Invalid walkthrough/);
  assert.match(await readFile(join(built.output,'index.html'),'utf8'),/mintlens-mode/);
});
