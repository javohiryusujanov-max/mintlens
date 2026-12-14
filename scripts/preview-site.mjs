import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { buildSite } from '../src/site-build.mjs';
const built = await buildSite();
const { default: worker } = await import(pathToFileURL(built.worker));
const port = Number(process.env.MINTLENS_SITE_PORT || 4176);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Use a port from 1024 to 65535.');
const server = createServer(async (incoming, outgoing) => {
  if (incoming.headers.host !== `127.0.0.1:${port}`) { outgoing.writeHead(403); outgoing.end('Use the local preview URL.'); return; }
  try {
    const chunks = []; let size = 0;
    for await (const chunk of incoming) { size += chunk.length; if (size > 2048) { outgoing.writeHead(413); outgoing.end('Request too large'); return; } chunks.push(chunk); }
    const response = await worker.fetch(new Request(`http://127.0.0.1:${port}${incoming.url}`, { method: incoming.method, headers: incoming.headers, ...(!['GET', 'HEAD'].includes(incoming.method) ? { body: Buffer.concat(chunks) } : {}) }), process.env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
      const reader = response.body.getReader(); const cancel = () => reader.cancel().catch(() => {}); outgoing.once('close', cancel);
      try { for (;;) { const { value, done } = await reader.read(); if (done) break; if (!outgoing.destroyed) outgoing.write(Buffer.from(value)); } }
      finally { outgoing.removeListener('close', cancel); await reader.cancel().catch(() => {}); reader.releaseLock(); outgoing.end(); }
    } else outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch { outgoing.writeHead(500); outgoing.end('The preview could not complete the request.'); }
});
server.listen(port, '127.0.0.1', () => console.log(`MintLens public workspace preview: http://127.0.0.1:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
