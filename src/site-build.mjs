import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDemo } from './demo-build.mjs';
import { build } from 'esbuild';
const projectRoot = fileURLToPath(new URL('..', import.meta.url));

export async function buildSite({ root = projectRoot } = {}) {
  const built = await buildDemo({ root });
  const assets = {};
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4' };
  for (const path of built.files.filter(path => path !== '/')) {
    const binary = path.endsWith('.mp4');
    let bytes = await readFile(join(built.output, path));
    if (path === '/index.html') bytes = Buffer.from(bytes.toString().replace('content="recorded"', 'content="hosted"').replace('Recorded investigation walkthrough', 'Solana research workspace'));
    assets[path] = { type: types[extname(path)], base64: binary, data: bytes.toString(binary ? 'base64' : 'utf8') };
  }
  const entry = await readFile(join(root, 'worker', 'site-entry.mjs'), 'utf8');
  const output = resolve(root, '.local', 'site-build');
  await rm(output, { recursive: true, force: true }); await mkdir(join(output, 'dist', 'server'), { recursive: true });
  const module = `const SITE_ASSETS = ${JSON.stringify(assets)};\n${entry}`;
  const worker = join(output, 'dist', 'server', 'index.js');
  await build({ stdin: { contents: module, resolveDir: join(root, 'worker'), sourcefile: 'site-entry.mjs' }, bundle: true, platform: 'browser', format: 'esm', target: 'es2022', outfile: worker });
  return { output, worker, bytes: (await readFile(worker)).length, assetCount: Object.keys(assets).length };
}
