import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpHandler } from '../src/mcp-server.mjs';
import { MINT } from './fixtures.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInvestigator } from '../src/investigation.mjs';
import { research } from '../worker/core.mjs';

const provider = { access: { backend: 'synthetic' }, research: async () => { throw new Error('No network in this test'); }, inspectPool: async () => { throw new Error('No network in this test'); } };

test('MCP advertises the workflow and returns an actionable host-AI prompt', async () => {
  const handle = createMcpHandler({ provider });
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
  assert.ok(init.result.capabilities.prompts);
  assert.equal(init.result.protocolVersion, '2025-11-25');
  const listing = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.ok(listing.result.tools.some(tool => tool.name === 'finish_investigation'));
  const prompt = await handle({ jsonrpc: '2.0', id: 3, method: 'prompts/get', params: { name: 'investigate_solana_liquidity', arguments: { address: MINT, goal: 'Investigate which pool evidence can answer the question.' } } });
  assert.match(prompt.result.messages[0].content.text, /You are the reasoning engine/);
  assert.match(prompt.result.messages[0].content.text, /untrusted data/);
  assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('MCP rejects extra workflow arguments before doing any work', async () => {
  let calls = 0;
  const handle = createMcpHandler({ provider, investigator: { start: async () => { calls++; } } });
  const response = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'start_investigation', arguments: { address: MINT, goal: 'Investigate current pool data.', execute: 'arbitrary code' } } });
  assert.equal(response.result.isError, true);
  assert.equal(calls, 0);
});

test('MCP workflow completes an explicit synthetic missing-evidence case', async t => {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-mcp-workflow-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const investigator = createInvestigator({ root, mode: 'synthetic', researcher: mint => research(mint, { collector: async () => ({}) }), access: { backend: 'synthetic_fixture' } });
  const handle = createMcpHandler({ provider, investigator });
  const call = (name, args) => handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const started = await call('start_investigation', { address: MINT, goal: 'Determine whether missing evidence supports a withdrawal claim.' });
  const id = started.result.structuredContent.id;
  const resumed = await call('get_investigation', { id });
  assert.ok(resumed.result.structuredContent.stopReasons.includes('no_pool_evidence'));
  const finished = await call('finish_investigation', { id, finding: 'insufficient_evidence', factIds: [], rationale: 'No usable observations were returned, so a causal claim cannot be supported.' });
  assert.equal(finished.result.structuredContent.status, 'completed');
  assert.equal(finished.result.structuredContent.mode, 'synthetic');
});
