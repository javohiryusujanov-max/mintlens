import { createInterface } from 'node:readline';
import { createMcpHandler } from '../src/mcp-server.mjs';

const handleMcp = createMcpHandler();

// MCP stdio is newline-delimited JSON. Keep stdout reserved for protocol responses.
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  if (!line.trim()) continue;
  let response;
  try {
    if (Buffer.byteLength(line) > 1_000_000) throw new Error('Input too large');
    let message;
    try { message = JSON.parse(line); }
    catch { response = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }; }
    if (message !== undefined) response = await handleMcp(message);
  } catch {
    response = { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
  }
  if (response !== null && response !== undefined) process.stdout.write(JSON.stringify(response) + '\n');
}
