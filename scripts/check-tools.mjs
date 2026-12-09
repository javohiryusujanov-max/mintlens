import { mkdir, writeFile } from 'node:fs/promises';
import { CoinGeckoClient, COINGECKO_MCP } from '../worker/core.mjs';

const DOCS_MCP = 'https://docs.coingecko.com/mcp';
const results = { checkedAt: new Date().toISOString(), servers: {} };

for (const [name, endpoint] of [['coingecko', COINGECKO_MCP], ['coingecko-docs', DOCS_MCP]]) {
  // Reuse the protocol reader while directing this diagnostic to the selected server.
  const client = new CoinGeckoClient((_url, options) => fetch(endpoint, options));
  await client.initialize();
  const listing = await client.request('tools/list', {});
  if (!Array.isArray(listing.tools) || listing.tools.length === 0) throw new Error(`${name} returned no tools.`);
  results.servers[name] = { endpoint, tools: listing.tools };
  console.log(JSON.stringify({ server: name, tools: listing.tools.map(tool => tool.name) }));
  const tool = name === 'coingecko' ? 'search_docs' : 'search_coingecko_api';
  if (!listing.tools.some(candidate => candidate.name === tool)) throw new Error(`${name} does not expose ${tool}; inspect its current schema.`);
  const args = name === 'coingecko'
    ? { query: 'TypeScript SDK retrieve onchain token market data by address and top pools on Solana; exact client method names', language: 'typescript' }
    : { query: 'Solana onchain token data by address and top pools endpoint parameters coverage' };
  const search = await client.request('tools/call', { name: tool, arguments: args });
  if (search.isError) throw new Error(`${name} documentation query failed.`);
  results.servers[name].documentationSearch = search;
  console.log(JSON.stringify({ server: name, documentationQuery: 'passed' }));
}

await mkdir('.local', { recursive: true });
await writeFile('.local/tool-check.json', JSON.stringify(results, null, 2) + '\n');
console.log('Both MCP servers responded to tool discovery and documentation queries. Full diagnostic: .local/tool-check.json');
