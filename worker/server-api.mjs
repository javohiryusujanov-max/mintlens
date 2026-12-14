// Server only: runtime secrets are never read while building browser assets.
import { KeylessOnchainClient } from './keyless-rest.mjs';
import { research, poolObservation } from './core.mjs';
import { createRugCheckReader } from './rugcheck.mjs';
import { createMarketPanels } from './market-panels.mjs';
import { createPublicResearchApi } from './public-api.mjs';
import { readCapturedMigration } from './migration-receipt.mjs';
import { readPresetSnapshot } from './preset-snapshots.mjs';
import { createLivePriceBridge } from './live-price.mjs';

export function createServerApi(env = {}, options = {}) {
  const key = env.COINGECKO_PRO_API_KEY;
  if (key && !/^CG-[A-Za-z0-9_-]{16,}$/.test(key)) throw new Error('Invalid server API configuration.');
  class ServerClient extends KeylessOnchainClient {
    requestSpec(path) {
      return key ? { url: new URL(`https://pro-api.coingecko.com/api/v3/onchain${path}`), headers: { accept: 'application/json', 'x-cg-pro-api-key': key } } : super.requestSpec(path);
    }
  }
  const client = new ServerClient(options.fetcher, { retryAttempts: 3, ...options });
  const livePriceStream = env.MINTLENS_LIVE_PRICE_ENABLED === '1' && key ? createLivePriceBridge({ key, ...(options.livePriceOptions ?? {}) }) : null;
  return createPublicResearchApi({ ...options, presetReader: readPresetSnapshot, freshTtlMs: 300000, livePriceStream, historicalMigrationReader: readCapturedMigration, rugcheckReader: createRugCheckReader(options), extraReadLimit: 36, marketPanels: createMarketPanels({ client, ...options }),
    researcher: address => research(address, { mode: 'live', sourceBackend: key ? 'pro_rest' : 'keyless_geckoterminal_rest', collector: mint => client.collect(mint) }),
    inspector: async (address, pool) => poolObservation(address, pool, await client.get(`/networks/solana/pools/${pool}`)),
  });
}
