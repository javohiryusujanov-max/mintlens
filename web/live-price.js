// Public parser for the same-origin bridge; no provider credentials or URLs.
export function livePriceFresh(value, now = Date.now()) {
  if (!value) return false;
  const ages = [value.providerUpdatedAt, value.receivedAt].map(time => now - Date.parse(time));
  return ages.every(age => Number.isFinite(age) && age >= -30000 && age <= 15000);
}
export function livePriceEvent(value, address) {
  if (value?.kind === 'price') {
    if (value.address !== address || value.network !== 'solana' || typeof value.priceUsd !== 'number' || !Number.isFinite(value.priceUsd) || value.priceUsd <= 0 || !Number.isFinite(Date.parse(value.providerUpdatedAt)) || !Number.isFinite(Date.parse(value.receivedAt)) || value.source?.provider !== 'CoinGecko' || value.source?.channel !== 'OnchainSimpleTokenPrice' || !/^[a-f0-9]{64}$/.test(value.source?.sha256 ?? '')) return null;
    return { kind: 'price', address, priceUsd: value.priceUsd, providerUpdatedAt: value.providerUpdatedAt, receivedAt: value.receivedAt, sha256: value.source.sha256 };
  }
  if (value?.kind === 'status' && ['connecting','waiting_for_price'].includes(value.status)) return { kind: 'status', status: value.status };
  if (value?.kind === 'ended' && ['window_complete','no_matching_update','message_limit','provider_rejected','unavailable','disconnected','update_limit','cancelled'].includes(value.status)) return { kind: 'ended', status: value.status };
  return null;
}
export async function readLivePrice(response, address, onEvent) {
  if (!response.ok) {
    throw new Error(response.status === 429 ? 'Live watch capacity is busy. Try again in a minute.' : response.status === 409 ? 'This report link expired. Refresh the token before starting a live watch.' : 'Live price source is unavailable. The captured report is unchanged.');
  }
  if (!response.headers.get('content-type')?.startsWith('application/x-ndjson') || !response.body) throw new Error('Live source returned an unsupported response.');
  const reader = response.body.getReader(), decoder = new TextDecoder(); let text = '', bytes = 0, ended = false;
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      bytes += value.byteLength; if (bytes > 150000) throw new Error('Live watch message limit reached.');
      text += decoder.decode(value, { stream: true }); let end;
      while ((end = text.indexOf('\n')) >= 0) {
        const line = text.slice(0, end); text = text.slice(end + 1); if (!line) continue;
        let parsed; try { parsed = JSON.parse(line); } catch { throw new Error('Live source returned an invalid update.'); }
        const event = livePriceEvent(parsed, address); if (!event) throw new Error('Live source identity or receipt could not be validated.');
        onEvent(event); if (event.kind === 'ended') { ended = true; return; }
      }
    }
    if (text.trim() || !ended) throw new Error('Live price connection ended without a completed watch status.');
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
