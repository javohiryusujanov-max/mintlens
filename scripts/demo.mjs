import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { buildDemo } from '../src/demo-build.mjs';

const port = Number(process.env.MINTLENS_DEMO_PORT || 4175);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('MINTLENS_DEMO_PORT must be a port from 1024 to 65535.');
const built = await buildDemo(); const files = new Set(built.files);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.mp4': 'video/mp4' };
const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff'); response.setHeader('Referrer-Policy', 'no-referrer'); response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
  if (request.headers.host !== `127.0.0.1:${port}`) { response.writeHead(403); response.end('Use the local demo URL.'); return; }
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (request.method !== 'GET' || url.search || !files.has(url.pathname)) { response.writeHead(404); response.end('Not found.'); return; }
  const file = url.pathname === '/' ? '/index.html' : url.pathname;
  try {
    if (file.startsWith('/memos/')) response.setHeader('Content-Disposition', `attachment; filename="mintlens-recorded-${file.split('/').at(-1)}"`);
    const content = await readFile(join(built.output, file));
    if (extname(file) === '.mp4') {
      response.setHeader('Accept-Ranges', 'bytes');
      if (request.headers.range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range);
        const start = match ? Number(match[1]) : NaN;
        const end = match?.[2] ? Math.min(Number(match[2]), content.length - 1) : content.length - 1;
        if (!Number.isSafeInteger(start) || start < 0 || start >= content.length || !Number.isSafeInteger(end) || end < start) {
          response.writeHead(416, { 'Content-Range': `bytes */${content.length}` }); response.end(); return;
        }
        response.writeHead(206, { 'Content-Type': types['.mp4'], 'Content-Range': `bytes ${start}-${end}/${content.length}`, 'Content-Length': end - start + 1 }); response.end(content.subarray(start, end + 1)); return;
      }
    }
    response.writeHead(200, { 'Content-Type': types[extname(file)], 'Content-Length': content.length }); response.end(content);
  } catch { response.writeHead(404); response.end('Demo file unavailable.'); }
});
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use. Set MINTLENS_DEMO_PORT to another port.` : 'The demo server could not start.'); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`MintLens recorded walkthrough: http://127.0.0.1:${port}\nRead-only saved examples. No API key, model, wallet or live provider calls.`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
