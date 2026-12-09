import { loadEnvFile } from 'node:process';
import { mkdir } from 'node:fs/promises';
import { ProDataClient, PROJECT_ROOT } from '../src/provider.mjs';
import { atomicJson } from '../src/store.mjs';

try {
  try { loadEnvFile(`${PROJECT_ROOT}/.env`); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const client = new ProDataClient({ key: process.env.COINGECKO_PRO_API_KEY });
  // Current default example from the official event endpoint reference.
  const defaultPool = 'G9YxfMcZQiW7EmsU1Asxuomcm5iQrBDKpbozuTM2iwne';
  const pool = process.argv[2] ?? defaultPool;
  const observation = await client.poolPayload(pool);
  if (observation.data?.attributes?.address !== pool || observation.data?.id !== `solana_${pool}`) throw new Error('Pool identity mismatch.');
  const page = await client.liquidityEventsPage(pool, { perPage: 5 });
  if (!Array.isArray(page.data)) throw new Error('Unexpected event response.');
  await mkdir(`${PROJECT_ROOT}/.local`, { recursive: true });
  const result = { checkedAt: new Date().toISOString(), pool, observation, page };
  await atomicJson(`${PROJECT_ROOT}/.local/liquidity-event-probe-${pool}.json`, result);
  if (pool === defaultPool) await atomicJson(`${PROJECT_ROOT}/.local/liquidity-event-probe.json`, result);
  console.log(JSON.stringify({ checkedAt: result.checkedAt, status: 'passed', pool,
    dex: observation.data.relationships?.dex?.data?.id,
    baseTokenId: observation.data.relationships?.base_token?.data?.id,
    quoteTokenId: observation.data.relationships?.quote_token?.data?.id,
    eventsReturned: page.data.length, eventKinds: [...new Set(page.data.map(event => event.attributes?.kind))],
    timestamps: page.data.map(event => event.attributes?.block_timestamp), morePages: page.meta?.next_cursor != null,
  }, null, 2));
} catch { console.error('Liquidity-event capability check failed; no credential was printed.'); process.exitCode = 1; }
