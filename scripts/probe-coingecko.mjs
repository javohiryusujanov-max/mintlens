import { mkdir, writeFile } from 'node:fs/promises';
import { readRpc as rpcResponse } from '../worker/core.mjs';

const endpoint = 'https://mcp.api.coingecko.com/mcp';
let session;
let protocol = '2024-11-05';
let nextId = 0;
async function request(method, params, notification = false) {
  const id = ++nextId;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream',
      'mcp-protocol-version': protocol,
      ...(session ? { 'mcp-session-id': session } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', ...(!notification ? { id } : {}), method, ...(params ? { params } : {}) }),
    signal: AbortSignal.timeout(45000),
  });
  session = response.headers.get('mcp-session-id') ?? session;
  if (notification) { await response.body?.cancel(); return; }
  return rpcResponse(response, id);
}
const init = await request('initialize', { protocolVersion: protocol, capabilities: {}, clientInfo: { name: 'mintlens', version: '0.1.0' } });
protocol = init.protocolVersion;
await request('notifications/initialized', undefined, true);
const docs = await request('tools/call', { name: 'search_docs', arguments: {
  query: 'client.onchain.networks.tokens.info.get and client.onchain.networks.tokens.pools.get TypeScript Solana', language: 'typescript',
} });
await mkdir('evidence/capabilities', { recursive: true });
await writeFile('evidence/capabilities/sdk-search.json', JSON.stringify(docs, null, 2) + '\n');
console.log(JSON.stringify(docs).slice(0, 15000));
