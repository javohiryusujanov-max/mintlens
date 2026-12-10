import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { readRpc, CoinGeckoClient, handleMcp } from '../worker/core.mjs';
import { MINT, POOL_A, raw, pool } from './fixtures.mjs';

test('JSON-RPC rejects throttles, errors and mismatched identities', async () => {
  await assert.rejects(readRpc(new Response('', { status: 429 }), 1), /rate limit/);
  await assert.rejects(readRpc(Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32600 } }), 1), /protocol error/);
  await assert.rejects(readRpc(Response.json({ jsonrpc: '2.0', id: 2, result: {} }), 1), /identity/);
});

test('SSE parsing accepts split chunks, other events and a final unterminated event', async () => {
  const text = 'event: ping\ndata: {"jsonrpc":"2.0","id":99,"result":{}}\n\ndata: {"jsonrpc":"2.0","id":7,"result":{"ok":true}}';
  const bytes = new TextEncoder().encode(text);
  const body = new ReadableStream({ start(controller) {
    for (let i = 0; i < bytes.length; i += 11) controller.enqueue(bytes.slice(i, i + 11));
    controller.close();
  } });
  assert.deepEqual(await readRpc(new Response(body, { headers: { 'content-type': 'text/event-stream' } }), 7), { ok: true });
});

test('provider requests use the verified SDK method and decode real wrapper shape', async () => {
  const evidence = raw(); const codes = [];
  const fetcher = async (_url, options) => {
    const message = JSON.parse(options.body);
    if (message.method === 'notifications/initialized') return new Response(null, { status: 204 });
    let result;
    if (message.method === 'initialize') result = { protocolVersion: '2024-11-05' };
    else {
      codes.push(message.params.arguments.code);
      const resultPayload = codes.at(-1).includes('pools.getAddress') ? { data: pool() } : evidence;
      result = { content: [{ type: 'text', text: JSON.stringify({ result: resultPayload }) }] };
    }
    return Response.json({ jsonrpc: '2.0', id: message.id, result });
  };
  const client = new CoinGeckoClient(fetcher);
  assert.deepEqual(await client.collect(MINT), evidence);
  assert.match(codes[0], /tokens\.getAddress/);
  assert.doesNotMatch(codes[0], /tokens\.get\(/);
  assert.equal((await client.inspectPool(MINT, POOL_A)).poolAddress, POOL_A);
});

test('MCP tools reject extra arguments and expose a real follow-up tool', async () => {
  const call = (name, args) => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const extra = await handleMcp(call('research_solana_token', { address: MINT, arbitrary: 'code' }));
  assert.equal(extra.result.isError, true);
  const policyExtra = await handleMcp(call('get_research_policy', { arbitrary: true }));
  assert.equal(policyExtra.result.isError, true);
  const followed = await handleMcp(call('inspect_solana_pool', { address: MINT, poolAddress: POOL_A }), undefined, async () => ({ verified: true }));
  assert.equal(followed.result.structuredContent.verified, true);
  assert.equal(await handleMcp({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('stdio server runs from a clean directory and emits protocol JSON only', () => {
  const input = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_research_policy', arguments: {} } },
  ].map(JSON.stringify).join('\n') + '\ninvalid json\n';
  const child = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/mcp.mjs', import.meta.url))], { input, encoding: 'utf8', cwd: tmpdir(), timeout: 5000 });
  assert.equal(child.status, 0, child.stderr);
  const responses = child.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(responses.length, 4);
  assert.ok(responses[1].result.tools.some(tool => tool.name === 'inspect_solana_pool'));
  assert.ok(responses[2].result.structuredContent.constraints.includes('read-only'));
  assert.equal(responses[3].error.code, -32700);
});

test('invalid CLI draft errors do not echo the contents of a private input file', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mintlens-draft-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fakePrivateValue = 'CG-' + 'y'.repeat(32);
  const path = join(dir, 'invalid.json'); await writeFile(path, fakePrivateValue);
  const child = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/investigate.mjs', import.meta.url)), 'finish', '00000000-0000-0000-0000-000000000000', path], { encoding: 'utf8', env: { ...process.env, COINGECKO_ACCESS_MODE: 'keyless' }, timeout: 5000 });
  assert.equal(child.status, 1);
  assert.ok(!child.stderr.includes(fakePrivateValue));
  assert.match(child.stderr, /could not be read as JSON/);
});
