import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, writeFile, mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { buildSite } from '../src/site-build.mjs';
const project = fileURLToPath(new URL('..', import.meta.url));

test('public Worker packages the browser allowlist, preserves recordings and never includes private configuration', async t => {
  const root = await mkdtemp(join(tmpdir(),'mintlens-public-build-')); t.after(()=>rm(root,{recursive:true,force:true}));
  for (const name of ['web','worker','demo']) await cp(join(project,name),join(root,name),{recursive:true});
  await mkdir(join(root,'evidence','capabilities'),{recursive:true});
  await cp(join(project,'evidence','capabilities','migration-finalized-rpc-receipt.json'),join(root,'evidence','capabilities','migration-finalized-rpc-receipt.json'));
  await cp(join(project,'evidence','preset-snapshots.json'),join(root,'evidence','preset-snapshots.json'));
  await mkdir(join(root,'src'));
  for (const name of ['liquidity-events.mjs','promotion-context.mjs','migration-observer.mjs','solana-verification.mjs','raydium-verification.mjs']) await cp(join(project,'src',name),join(root,'src',name));
  await writeFile(join(root,'.env'),'PRIVATE_BUILD_CANARY=never-include-this'); await mkdir(join(root,'.local')); await writeFile(join(root,'.local','raw.json'),'RAW_BUILD_CANARY');
  await mkdir(join(root,'docs')); await writeFile(join(root,'docs','mintlens-demo.mp4'),Buffer.from('0123456789'));
  const built = await buildSite({root});
  const source = await readFile(built.worker,'utf8');
  assert.ok(!source.includes('PRIVATE_BUILD_CANARY')); assert.ok(!source.includes('RAW_BUILD_CANARY'));
  const {default:worker} = await import(pathToFileURL(built.worker));
  const home = await worker.fetch(new Request('https://mintlens.test/'));
  assert.equal(home.status,200); assert.match(await home.text(),/mintlens-mode" content="hosted/);
  assert.match(home.headers.get('Content-Security-Policy'),/https:\/\/api.dexscreener.com https:\/\/solana-rpc.publicnode.com wss:\/\/pumpportal.fun/);
  // Every relative import in the public data graph must resolve to an allowed
  // asset. This catches Node-only or missing transitive browser dependencies.
  for (const name of ['public-api.mjs','public-forensics.mjs','promotion-context.mjs','migration-observer.mjs','solana-verification.mjs','liquidity-events.mjs','raydium-verification.mjs']) {
    const asset = await worker.fetch(new Request(`https://mintlens.test/${name}`)); assert.equal(asset.status,200);
    const text = await asset.text(); assert.doesNotMatch(text,/\bBuffer\b|from ['"]node:/);
    for (const [, path] of text.matchAll(/from ['"]([^'"]+)['"]/g)) assert.equal((await worker.fetch(new Request(new URL(path, `https://mintlens.test/${name}`)))).status,200);
  }
  assert.equal((await worker.fetch(new Request('https://mintlens.test/.env'))).status,404);
  assert.equal((await worker.fetch(new Request('https://mintlens.test/preset-snapshots.json'))).status,404);
  assert.equal((await worker.fetch(new Request('https://mintlens.test/preset-snapshots.mjs'))).status,404);
  assert.equal((await worker.fetch(new Request('https://mintlens.test/migration-receipt.mjs'))).status,404);
  assert.equal((await worker.fetch(new Request('https://mintlens.test/live-price.mjs'))).status,404);
  const liveClient = await worker.fetch(new Request('https://mintlens.test/live-price.js'));
  assert.equal(liveClient.status,200); assert.doesNotMatch(await liveClient.text(),/stream\.coingecko\.com|COINGECKO_PRO_API_KEY/);
  assert.equal((await worker.fetch(new Request('https://mintlens.test/evidence/capabilities/migration-finalized-rpc-receipt.json'))).status,404);
  assert.equal((await worker.fetch(new Request('https://mintlens.test/api/workspace'))).status,404);
  const record = await (await worker.fetch(new Request('https://mintlens.test/recording.json'))).json();
  assert.equal(record.workspace.demo.readOnly,true); assert.equal(Object.keys(record.investigations).length,3);
  const range = await worker.fetch(new Request('https://mintlens.test/mintlens-demo.mp4',{headers:{Range:'bytes=2-5'}}));
  assert.equal(range.status,206); assert.equal(range.headers.get('content-range'),'bytes 2-5/10'); assert.equal(await range.text(),'2345');
  const suffix = await worker.fetch(new Request('https://mintlens.test/mintlens-demo.mp4',{headers:{Range:'bytes=-2'}}));
  assert.equal(await suffix.text(),'89');
  assert.equal((await worker.fetch(new Request('https://mintlens.test/mintlens-demo.mp4',{headers:{Range:'bytes=10-20'}}))).status,416);
});
