import { mkdir, writeFile } from 'node:fs/promises';
import { CoinGeckoClient, PRESETS, research, markdownReport } from '../worker/core.mjs';

const client = new CoinGeckoClient();
const original = client.request.bind(client);
client.request = async (...args) => {
  const result = await original(...args);
  if (args[0] === 'tools/call') {
    await mkdir('.local', { recursive: true });
    await writeFile('.local/coingecko-execution.json', JSON.stringify(result, null, 2) + '\n');
    console.log('Execution result shape:', JSON.stringify({ keys: Object.keys(result), contentTypes: result.content?.map(block => block.type) }));
  }
  return result;
};
const report = await research(PRESETS[1].address, { mode: 'live', collector: mint => client.collect(mint) });
await mkdir('.local/live', { recursive: true });
await mkdir('outputs', { recursive: true });
await writeFile('.local/live/usdc-report.json', JSON.stringify(report, null, 2) + '\n');
await writeFile('outputs/usdc-report.md', markdownReport(report));
console.log(JSON.stringify({ id: report.id, status: report.status, token: report.facts.symbol, coverage: report.coverage, sources: report.sources.map(source => ({ id: source.id, status: source.status })) }));
if (report.coverage.available === 0) process.exitCode = 1;
