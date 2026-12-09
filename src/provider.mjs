// Backend-only configuration. Never import this module in a browser bundle.
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { CoinGeckoClient, mintAddress, poolObservation, research } from '../worker/core.mjs';
import { createTransactionReader, createPromotionReader } from './supplemental-data.mjs';
import { captureMigrations } from './migration-observer.mjs';

export const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));

export class ProDataClient {
  #key;
  #fetcher;
  constructor({ key, fetcher = fetch }) {
    if (typeof key !== 'string' || !/^CG-[A-Za-z0-9_-]{16,}$/.test(key)) throw new Error('A valid private CoinGecko key is required.');
    this.#key = key; this.#fetcher = fetcher;
  }
  async #get(path, parameters = {}) {
    const url = new URL(`https://pro-api.coingecko.com/api/v3${path}`);
    for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, String(value));
    let response;
    try {
      response = await this.#fetcher(url.href, { headers: { 'x-cg-pro-api-key': this.#key, accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(20000) });
    } catch { throw new Error('CoinGecko request failed or timed out.'); }
    if (!response.ok) {
      await response.body?.cancel();
      const error = new Error(`CoinGecko returned HTTP ${response.status}.`); error.status = response.status; throw error;
    }
    try { return await response.json(); } catch { throw new Error('CoinGecko returned invalid JSON.'); }
  }
  async collect(address) {
    mintAddress(address);
    const base = `/onchain/networks/solana/tokens/${address}`;
    const tasks = [['info', `${base}/info`, {}], ['market', base, {}],
      ['pools', `${base}/pools`, { include: 'base_token,quote_token,dex', page: 1 }]];
    const output = {};
    await Promise.all(tasks.map(async ([name, path, params]) => {
      try { output[name] = { status: 'ok', payload: await this.#get(path, params), observedAt: new Date().toISOString() }; }
      catch (error) { output[name] = { status: 'unavailable', error: error.message, observedAt: new Date().toISOString() }; }
    }));
    return output;
  }
  async inspectPool(address, poolAddress) {
    mintAddress(address); mintAddress(poolAddress);
    const payload = await this.#get(`/onchain/networks/solana/pools/${poolAddress}`, { include: 'base_token,quote_token,dex' });
    return poolObservation(address, poolAddress, payload);
  }
  async poolPayload(poolAddress) {
    mintAddress(poolAddress);
    return this.#get(`/onchain/networks/solana/pools/${poolAddress}`, { include: 'base_token,quote_token,dex' });
  }
  async liquidityEventsPage(poolAddress, { cursor, perPage = 50 } = {}) {
    mintAddress(poolAddress);
    if (!Number.isInteger(perPage) || perPage < 1 || perPage > 50 || (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 8192))) throw new Error('Invalid liquidity-event pagination.');
    return this.#get(`/onchain/networks/solana/pools/${poolAddress}/liquidity_events`, { per_page: perPage, ...(cursor === undefined ? {} : { cursor }) });
  }
}

export function createDataProvider({ env = process.env, fetcher = fetch, now = Date.now, mode = 'live' } = {}) {
  if (!['live', 'synthetic', 'replay'].includes(mode)) throw new Error('Invalid evidence mode.');
  const preference = env.COINGECKO_ACCESS_MODE || 'auto';
  if (!['auto', 'pro', 'keyless'].includes(preference)) throw new Error('COINGECKO_ACCESS_MODE must be auto, pro or keyless.');
  const expiry = env.COINGECKO_ACCESS_EXPIRES_ON || '2026-12-31';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isFinite(Date.parse(`${expiry}T00:00:00Z`))) throw new Error('Invalid API access expiry date.');
  const expired = new Date(now()).toISOString().slice(0, 10) > expiry;
  const key = env.COINGECKO_PRO_API_KEY;
  if (preference === 'pro' && (!key || expired)) throw new Error('Authenticated access is missing or expired; select keyless mode explicitly.');
  const usePro = preference !== 'keyless' && !!key && !expired;
  const client = usePro ? new ProDataClient({ key, fetcher }) : new CoinGeckoClient(fetcher);
  const access = { backend: usePro ? 'pro_rest' : 'keyless_mcp',
    reason: usePro ? 'configured_key' : preference === 'keyless' ? 'explicit_keyless' : expired && key ? 'access_expired' : 'no_key',
    configuredExpiryDate: expiry, liquidityEventsConfigured: usePro,
    transactionRpcProvider: env.SOLANA_RPC_PROVIDER || 'publicnode', migrationStreamConfigured: true, promotionContextConfigured: true };
  const transactionReader = createTransactionReader({ provider: access.transactionRpcProvider, fetcher, now });
  const promotionReader = createPromotionReader({ fetcher, now });
  return { access,
    transactionReader, promotionReader,
    migrationObserver: options => captureMigrations({ ...options, now }),
    research: address => research(address, { mode, sourceBackend: access.backend, collector: mint => client.collect(mint) }),
    inspectPool: (address, pool) => client.inspectPool(address, pool),
    liquidityEventsPage: (pool, options) => {
      if (!usePro) throw new Error('Liquidity events require authenticated access; this run uses the keyless backend.');
      return client.liquidityEventsPage(pool, options);
    },
  };
}

export function configuredDataProvider(root = PROJECT_ROOT) {
  try { loadEnvFile(`${root}/.env`); } catch (error) { if (error.code !== 'ENOENT') throw new Error('Private API configuration could not be loaded.'); }
  return createDataProvider();
}
