import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../worker/core.mjs';
import { INVESTIGATION_POLICY } from './investigation.mjs';
import { createServerApi } from '../worker/server-api.mjs';

const uiRoot = fileURLToPath(new URL('../web/', import.meta.url));
const assets = new Map([['/', ['index.html', 'text/html; charset=utf-8']], ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/api.js', ['api.js', 'text/javascript; charset=utf-8']],
  ['/explorer.js', ['explorer.js', 'text/javascript; charset=utf-8']],
  ['/live-price.js', ['live-price.js', 'text/javascript; charset=utf-8']],
  ['/market-charts.js', ['market-charts.js', 'text/javascript; charset=utf-8']],
  ['/chart-vendor.js', ['../node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.mjs', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']], ['/mark.svg', ['mark.svg', 'image/svg+xml']]]);
const exactObject = (value, keys, required = keys) => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key)) || required.some(key => !Object.hasOwn(value, key))) throw new Error('Unexpected or missing request fields.');
  return value;
};
const bodyJson = async request => {
  if (request.headers['content-type'] !== 'application/json') throw new Error('Send an application/json request.');
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; if (size > 12000) throw new Error('Request is too large.'); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new Error('Request is not valid JSON.'); }
};

export function createWebServer({ root, workspace, investigator, access, mode = 'live' }) {
  const token = randomBytes(32).toString('hex');
  const publicApi = createServerApi(process.env);
  let creating = false;
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'");
    const send = (status, value, type = 'application/json; charset=utf-8') => {
      response.writeHead(status, { 'Content-Type': type });
      response.end(type.startsWith('application/json') ? JSON.stringify(value) : value);
    };
    const port = server.address()?.port;
    const origin = `http://127.0.0.1:${port}`;
    // Static interface files contain no private state. Permit opening their links
    // from another site; private API reads and all changes retain the origin guard.
    const publicAsset = request.method === 'GET' && assets.has(request.url);
    if (request.headers.host !== `127.0.0.1:${port}` || (request.headers.origin && request.headers.origin !== origin)
      || !publicAsset && ['cross-site', 'same-site'].includes(request.headers['sec-fetch-site'])) {
      send(403, { error: 'Use the local MintLens workspace URL.' }); return;
    }
    let url;
    try { url = new URL(request.url, origin); } catch { send(400, { error: 'Invalid request URL.' }); return; }
    if (request.method === 'GET' && assets.has(url.pathname) && !url.search) {
      const [file, type] = assets.get(url.pathname);
      try { send(200, await readFile(join(uiRoot, file)), type); } catch { send(503, { error: 'The local interface could not be loaded.' }); }
      return;
    }
    if (!url.pathname.startsWith('/api/') || url.search) { send(404, { error: 'Route not found.' }); return; }
    if (!['GET', 'POST'].includes(request.method)) { response.setHeader('Allow', 'GET, POST'); send(405, { error: 'Method not allowed.' }); return; }
    if (['/api/research', '/api/pool', '/api/context', '/api/migrations', '/api/migration-transaction', '/api/migration-reference', '/api/boosts', '/api/raydium-pool', '/api/raydium-pool-reference', '/api/history', '/api/quotes', '/api/rugcheck', '/api/live-price'].includes(url.pathname)) {
      if (request.method !== 'POST') { send(405, { error: 'Use POST for an explicit lookup.' }); return; }
      try {
        const args = await bodyJson(request);
        const result = await publicApi(new Request(url, { method: request.method, headers: request.headers, body: JSON.stringify(args) }));
        if (result.headers.get('content-type')?.startsWith('application/x-ndjson')) {
          response.writeHead(result.status, Object.fromEntries(result.headers)); const reader = result.body.getReader();
          const cancel = () => reader.cancel().catch(() => {}); response.once('close', cancel);
          try { for (;;) { const { value, done } = await reader.read(); if (done) break; if (!response.destroyed) response.write(Buffer.from(value)); } }
          finally { response.removeListener('close', cancel); await reader.cancel().catch(() => {}); reader.releaseLock(); response.end(); }
        } else send(result.status, await result.json());
      } catch { send(400, { error: 'Send a valid JSON lookup from the MintLens workspace.' }); }
      return;
    }
    if (request.method === 'POST') {
      const received = request.headers['x-mintlens-token'];
      if (request.headers.origin !== origin || typeof received !== 'string' || Buffer.byteLength(received) !== Buffer.byteLength(token)
        || !timingSafeEqual(Buffer.from(received), Buffer.from(token))) { send(403, { error: 'Reload the local workspace before making changes.' }); return; }
    }
    try {
      if (request.method === 'GET' && url.pathname === '/api/workspace') {
        const [runs, incidents] = await Promise.all([workspace.list(), investigator.listIncidents({ limit: 100 })]);
        send(200, { ...runs, incidents, access, version: VERSION, csrfToken: token,
          limits: INVESTIGATION_POLICY, ai: { runtime: 'host_client', connection: 'unverified', unattended: false } }); return;
      }
      if (request.method === 'POST' && url.pathname === '/api/investigations') {
        if (creating) { send(409, { error: 'A question is being saved. Wait for its response before trying again.' }); return; }
        const args = exactObject(await bodyJson(request), ['address', 'goal']);
        creating = true;
        try { send(201, await workspace.create(args)); } finally { creating = false; }
        return;
      }
      const caseRoute = /^\/api\/investigations\/([0-9a-f-]{36})(?:\/(prompt|memo))?$/.exec(url.pathname);
      if (request.method === 'GET' && caseRoute) {
        const [, id, action] = caseRoute;
        if (action === 'prompt') { send(200, await workspace.prompt({ id })); return; }
        const run = await workspace.get({ id });
        if (action === 'memo') {
          if (run.status !== 'completed' || !run.result) { send(409, { error: 'The AI client has not finished this memo.' }); return; }
          let memo;
          try { memo = await readFile(join(root, 'outputs', `investigation-${id}.md`), 'utf8'); }
          catch { send(404, { error: 'The saved memo file is unavailable.' }); return; }
          response.setHeader('Content-Disposition', `attachment; filename="mintlens-${id}.md"`);
          send(200, memo, 'text/markdown; charset=utf-8'); return;
        }
        if (run.result) { const { memoPath, ...result } = run.result; run.result = { ...result, memoUrl: `/api/investigations/${id}/memo` }; }
        send(200, run); return;
      }
      const reviewRoute = /^\/api\/incidents\/([a-f0-9]{64})\/review$/.exec(url.pathname);
      if (request.method === 'POST' && reviewRoute) {
        const args = exactObject(await bodyJson(request), ['status', 'expectedRevision', 'note']);
        send(200, await investigator.reviewIncident({ id: reviewRoute[1], ...args })); return;
      }
      send(404, { error: 'Route not found.' });
    } catch (error) {
      // Do not expose raw provider exceptions, paths, stack traces or configuration.
      const known = /^(Invalid |Question must |Enter a Solana token mint address\.|The mint address contains invalid base58 characters\.|A Solana mint must encode 32 bytes\.|Unexpected or missing |Send an application|Request is |Investigation not found|Saved question|Saved evidence mode|Queued question|Provide an incident|Incident |Local state is busy|Local state lock recovery is busy)/;
      const message = known.test(error.message) ? error.message : 'The local workspace could not complete that action. Saved evidence has been preserved.';
      const status = /changed|busy/.test(message) ? 409 : /not found/.test(message) ? 404 : known.test(message) ? 400 : 500;
      send(status, { error: message });
    }
  });
  return server;
}
