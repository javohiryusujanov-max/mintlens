// Server-only CoinGecko stream bridge. Never ship this module as a browser asset.
import { mintAddress, sha256 } from './core.mjs';
const CHANNEL = 'OnchainSimpleTokenPrice';
const IDENTIFIER = JSON.stringify({ channel: CHANNEL });
export function normalizeLivePrice(frame, address, now = Date.now()) {
  const p = frame?.message && typeof frame.message === 'object' ? frame.message : frame;
  if (!p || p.c !== 'G1' || p.n !== 'solana' || p.ta !== address || typeof p.p !== 'number' || !Number.isFinite(p.p) || p.p <= 0 || !Number.isSafeInteger(p.t)) return null;
  const updated = p.t * 1000;
  if (!Number.isSafeInteger(updated) || updated > now + 30000 || now - updated > 300000) return null;
  let poolAddress = null; try { if (typeof p.pa === 'string') poolAddress = mintAddress(p.pa); } catch {}
  return { address, network: 'solana', priceUsd: p.p, providerUpdatedAt: new Date(updated).toISOString(), receivedAt: new Date(now).toISOString(), poolAddress };
}
export function createLivePriceBridge({ key, socketFactory = url => new WebSocket(url), now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, durationMs = 30000, maxUpdates = 20, maxFrames = 80 } = {}) {
  let active = 0, starts = 0, windowStart = now();
  return {
    open(address, { signal } = {}) {
      mintAddress(address);
      if (!key || !/^CG-[A-Za-z0-9_-]{16,}$/.test(key)) return Response.json({ error: 'Live price streaming is not configured.' }, { status: 503 });
      if (now() - windowStart >= 60000) { windowStart = now(); starts = 0; }
      if (active >= 2 || starts >= 2) return Response.json({ error: 'Live watch capacity is busy. Try again after a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
      if (signal?.aborted) return Response.json({ error: 'Live watch was cancelled.' }, { status: 400 });
      active++; starts++;
      let socket, controller, done = false, timer, frames = 0, updates = 0, selected = false, lastProviderTime = -1, queue = Promise.resolve();
      const encoder = new TextEncoder();
      const emit = value => { if (!done) { try { controller.enqueue(encoder.encode(JSON.stringify(value) + '\n')); } catch {} } };
      const finish = status => {
        if (done) return; emit({ kind: 'ended', status, updates, receivedAt: new Date(now()).toISOString() }); done = true; active--; clearTimer(timer); signal?.removeEventListener('abort', cancel);
        try { socket?.close(1000); } catch {} try { controller.close(); } catch {}
      };
      const cancel = () => finish('cancelled');
      const body = new ReadableStream({
        start(value) {
          controller = value;
          emit({ kind: 'status', status: 'connecting', durationSeconds: durationMs / 1000, maximumUpdates: maxUpdates });
          timer = setTimer(() => finish(updates ? 'window_complete' : 'no_matching_update'), durationMs);
          signal?.addEventListener('abort', cancel, { once: true });
          // Runtime-only URL. No provider URL, welcome UUID, raw exception or key is returned.
          const url = new URL('wss://stream.coingecko.com/v1'); url.searchParams.set('x_cg_pro_api_key', key);
          try { socket = socketFactory(url.href); } catch { finish('unavailable'); return; }
          socket.addEventListener('open', () => { if (!done) socket.send(JSON.stringify({ command: 'subscribe', identifier: IDENTIFIER })); });
          socket.addEventListener('message', event => {
            if (done) return;
            if (++frames > maxFrames || typeof event.data !== 'string' || event.data.length > 50000) { finish('message_limit'); return; }
            queue = queue.then(async () => {
              if (done) return;
              let frame; try { frame = JSON.parse(event.data); } catch { return; }
              if (frame.type === 'confirm_subscription' && frame.identifier === IDENTIFIER && !selected) {
                selected = true; socket.send(JSON.stringify({ command: 'message', identifier: IDENTIFIER, data: JSON.stringify({ 'network_id:token_addresses': ['solana:' + address], action: 'set_tokens' }) }));
                emit({ kind: 'status', status: 'waiting_for_price' });
              }
              const p = frame.message && typeof frame.message === 'object' ? frame.message : frame;
              if (Number.isInteger(p.code) && p.code >= 4000) { finish('provider_rejected'); return; }
              if (!selected) return;
              const value = normalizeLivePrice(frame, address, now());
              if (!value || Date.parse(value.providerUpdatedAt) <= lastProviderTime) return;
              const fingerprint = await sha256(value); if (done) return;
              lastProviderTime = Date.parse(value.providerUpdatedAt); updates++;
              emit({ kind: 'price', ...value, source: { provider: 'CoinGecko', channel: CHANNEL, hashScope: 'Normalized live price update', sha256: fingerprint } });
              if (updates >= maxUpdates) finish('update_limit');
            }).catch(() => finish('unavailable'));
          });
          socket.addEventListener('error', () => finish('unavailable'));
          socket.addEventListener('close', () => finish(updates ? 'disconnected' : 'unavailable'));
        },
        cancel() { finish('cancelled'); }
      });
      return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Accel-Buffering': 'no' } });
    }
  };
}
