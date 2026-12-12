import { mintAddress, sha256 } from './core.mjs';
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const WSOL = 'So11111111111111111111111111111111111111112';
export function normalizeCandles(address, payload, now = Date.now()) {
  mintAddress(address);
  if (![payload?.meta?.base?.address, payload?.meta?.quote?.address].includes(address)) throw new Error('Chart token identity mismatch.');
  const rows = payload?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(rows) || rows.length > 168) throw new Error('Invalid candle response.');
  const seen = new Set();
  return rows.map(row => {
    if (!Array.isArray(row) || row.length !== 6 || row.some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0)) throw new Error('Invalid candle values.');
    const [time, open, high, low, close, volume] = row;
    if (!Number.isSafeInteger(time) || time > now / 1000 || seen.has(time) || low > Math.min(open, close) || high < Math.max(open, close) || low > high) throw new Error('Invalid candle range.');
    seen.add(time); return { time, open, high, low, close, volume };
  }).sort((a,b) => a.time-b.time);
}
export function normalizeQuote(payload, { inputMint, outputMint, amount, decimals, inputPrice, spotPrice }) {
  if (payload?.inputMint !== inputMint || payload?.outputMint !== outputMint || payload?.inAmount !== amount || !/^\d+$/.test(payload?.outAmount ?? '') || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw new Error('Quote identity or units mismatch.');
  const outputUnits = Number(payload.outAmount) / 10 ** decimals;
  const inputUnits = Number(amount) / 10 ** (inputMint === USDC ? 6 : 9);
  if (!(outputUnits > 0) || !(inputPrice > 0) || !Number.isFinite(outputUnits)) throw new Error('Quote has no usable output.');
  const executionPriceUsd = inputUnits * inputPrice / outputUnits;
  // V2 supplies a decimal fraction and, when present, its percentage counterpart.
  const fraction = Number(payload.priceImpactPct);
  const impact = typeof payload.priceImpactPct === 'string' && payload.priceImpactPct.trim() !== '' && Number.isFinite(fraction) ? fraction * 100 : null;
  const stated = typeof payload.priceImpact === 'number' ? payload.priceImpact : null;
  if (impact !== null && stated !== null && Math.abs(impact - stated) > 0.00001) throw new Error('Conflicting provider impact units.');
  return { status: 'available', inputMint, outputMint, inAmount: amount, outAmount: payload.outAmount, inputUnits, outputUnits,
    inputValueUsd: inputUnits * inputPrice, executionPriceUsd, impactPct: impact,
    providerInputValueUsd: typeof payload.inUsdValue === 'number' && Number.isFinite(payload.inUsdValue) ? payload.inUsdValue : null,
    providerOutputValueUsd: typeof payload.outUsdValue === 'number' && Number.isFinite(payload.outUsdValue) ? payload.outUsdValue : null,
    differenceVsSpotPct: spotPrice > 0 ? (executionPriceUsd / spotPrice - 1) * 100 : null,
    feeBps: Number.isFinite(payload.feeBps) ? payload.feeBps : null, feeMint: payload.feeMint ?? null,
    router: typeof payload.router === 'string' ? payload.router.slice(0,40) : 'unreported',
    scope: 'Aggregated indicative route, not an executed fill or a single-pool quote. Network fees excluded.' };
}
export function createMarketPanels({ client, fetcher = (url, init) => globalThis.fetch(url, init), now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)) }) {
  let lastQuote = -Infinity; const inputCache = new Map();
  return {
    async history(address, poolAddress) {
      const endpoint = `/networks/solana/pools/${poolAddress}/ohlcv/hour`;
      const payload = await client.get(endpoint, address);
      return { status: 'available', address, poolAddress, interval: '1 hour', currency: 'USD', candles: normalizeCandles(address, payload, now()),
        source: { id: 'C1', provider: 'CoinGecko', endpoint: endpoint + `?aggregate=1&limit=168&currency=usd&token=${address}&include_empty_intervals=false`, capturedAt: new Date(now()).toISOString(), sha256: await sha256(payload), url: `https://www.geckoterminal.com/solana/pools/${poolAddress}` } };
    },
    async quotes(report, size = null) {
      {
        const address = report.facts.address, inputMint = address === USDC ? WSOL : USDC;
        let reference = inputCache.get(inputMint);
        if (!reference || now() - reference.at > 60000) { reference = { payload: await client.get(`/networks/solana/tokens/${inputMint}`), at: now() }; inputCache.set(inputMint, reference); }
        const inputPayload = reference.payload;
        const input = inputPayload?.data?.attributes;
        const inputPrice = Number(input?.price_usd);
        if (input?.address !== inputMint || !(inputPrice > 0)) throw new Error('Input USD reference unavailable.');
        const decimals = report.facts.decimals;
        if (!Number.isInteger(decimals)) throw new Error('Output decimals unavailable; quotes cannot be converted safely.');
        const inputCapturedAt = new Date(reference.at).toISOString(), rows = [];
        for (const usd of (size === null ? [100, 500, 2500, 10000] : [size])) {
          if (![100,500,2500,10000].includes(usd)) throw new Error('Unsupported quote size.');
          const amount = String(Math.floor(usd / inputPrice * 10 ** (inputMint === USDC ? 6 : 9)));
          const slot = Math.max(now(), lastQuote + 2100);
          if (slot - now() > 6500) throw new Error('Quote queue is busy. Try again shortly.');
          lastQuote = slot; await sleep(Math.max(0, slot - now()));
          const endpoint = new URL('https://api.jup.ag/swap/v2/order'); endpoint.search = new URLSearchParams({ inputMint, outputMint: address, amount });
          let httpStatus = null;
          try {
            const response = await fetcher(endpoint.href, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { accept: 'application/json' } }); httpStatus = response.status;
            const reader = response.body?.getReader(); if (!reader) throw new Error('Empty quote');
            const chunks = []; let bytes = 0;
            try { for (;;) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; if (bytes > 500000) throw new Error('Quote exceeds size limit.'); chunks.push(value); } } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
            const body = new Uint8Array(bytes); let offset = 0; for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
            const text = new TextDecoder().decode(body);
            const payload = JSON.parse(text);
            const capturedAt = new Date(now()).toISOString();
            if (!response.ok) { rows.push({ usd, status: response.status === 400 && ['COULD_NOT_FIND_ANY_ROUTE','NO_ROUTES_FOUND'].includes(payload?.errorCode ?? payload?.error) ? 'no_route' : 'unavailable', httpStatus, capturedAt }); continue; }
            rows.push({ usd, ...normalizeQuote(payload, { inputMint, outputMint: address, amount, decimals, inputPrice, spotPrice: report.facts.priceUsd }), httpStatus, capturedAt, sha256: await sha256(payload) });
          } catch { rows.push({ usd, status: 'unavailable', httpStatus, capturedAt: new Date(now()).toISOString() }); }
        }
        return { address, rows, inputPriceUsd: inputPrice, inputPriceCapturedAt: inputCapturedAt, spotPriceUsd: report.facts.priceUsd, spotCapturedAt: report.completedAt,
          source: { id: 'J1', provider: 'Jupiter', endpoint: '/swap/v2/order (quote only; no taker)', capturedAt: new Date(now()).toISOString(), url: 'https://developers.jup.ag/docs/swap', sha256: await sha256(rows) } };
      }
    },
  };
}
