// SITE_ASSETS is generated from the browser allowlist, never from local state.
import { createServerApi } from './server-api.mjs';
let api, apiKey;
export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (!api || apiKey !== env.COINGECKO_PRO_API_KEY) { api = createServerApi(env); apiKey = env.COINGECKO_PRO_API_KEY; }
      return await api(request) ?? new Response('Not found', { status: 404 });
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    const path = url.pathname === '/' ? '/index.html' : url.pathname === '/about' ? '/about.html' : url.pathname;
    const asset = SITE_ASSETS[path];
    if (!asset || url.search) return new Response('Not found', { status: 404 });
    const headers = {
      'Content-Type': asset.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://coin-images.coingecko.com https://assets.coingecko.com https://assets.geckoterminal.com; media-src 'self'; connect-src 'self' https://api.geckoterminal.com https://api.dexscreener.com https://solana-rpc.publicnode.com wss://pumpportal.fun; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
    };
    if (path.startsWith('/memos/')) headers['Content-Disposition'] = `attachment; filename="mintlens-recorded-${path.split('/').at(-1)}"`;
    if (!asset.base64) return new Response(request.method === 'HEAD' ? null : asset.data, { headers });
    const content = Uint8Array.from(atob(asset.data), c => c.charCodeAt(0));
    headers['Accept-Ranges'] = 'bytes';
    const range = request.headers.get('range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      let start = match?.[1] ? Number(match[1]) : match?.[2] ? Math.max(0, content.length - Number(match[2])) : NaN;
      const end = match?.[1] && match[2] ? Math.min(Number(match[2]), content.length - 1) : content.length - 1;
      if (!Number.isSafeInteger(start) || start < 0 || start >= content.length || !Number.isSafeInteger(end) || end < start) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${content.length}` } });
      headers['Content-Range'] = `bytes ${start}-${end}/${content.length}`;
      headers['Content-Length'] = String(end - start + 1);
      return new Response(request.method === 'HEAD' ? null : content.slice(start, end + 1), { status: 206, headers });
    }
    headers['Content-Length'] = String(content.length);
    return new Response(request.method === 'HEAD' ? null : content, { headers });
  },
};
