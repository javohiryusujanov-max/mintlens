import { cp, mkdir, readFile, writeFile, rm, lstat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRecording } from '../web/api.js';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const names = ['app.js', 'api.js', 'explorer.js', 'market-charts.js', 'live-price.js', 'styles.css', 'mark.svg', 'about.html'];
export async function buildDemo({ root = projectRoot, output = join(root, 'dist') } = {}) {
  // Never package the local server, .env, raw provider payloads, or private state.
  if (resolve(output) !== resolve(root, 'dist')) throw new Error('Demo output must be this project\'s dist directory.');
  const recording = validateRecording(JSON.parse(await readFile(join(root, 'demo', 'recording.json'), 'utf8')));
  await rm(output, { recursive: true, force: true }); await mkdir(join(output, 'memos'), { recursive: true });
  const html = (await readFile(join(root, 'web', 'index.html'), 'utf8'))
    .replace('<meta name="color-scheme"', '<meta name="mintlens-mode" content="recorded">\n    <meta name="color-scheme"')
    .replace('<title>MintLens · Solana investigations</title>', '<title>MintLens · Recorded investigation walkthrough</title>');
  await writeFile(join(output, 'index.html'), html);
  for (const file of names) await cp(join(root, 'web', file), join(output, file));
  await cp(join(projectRoot, 'node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.mjs'), join(output, 'chart-vendor.js'));
  await cp(join(projectRoot, 'node_modules/lightweight-charts/LICENSE'), join(output, 'chart-LICENSE.txt'));
  await writeFile(join(output, 'chart-NOTICE.txt'), 'TradingView Lightweight Charts™\nCopyright (с) 2025 TradingView, Inc. https://www.tradingview.com/\n');
  const dataModules = ['core.mjs', 'keyless-rest.mjs', 'public-api.mjs', 'public-forensics.mjs'];
  for (const file of dataModules) {
    const source = await readFile(join(root, 'worker', file), 'utf8');
    await writeFile(join(output, file), source.replaceAll("from '../src/", "from './"));
  }
  // These pure evidence decoders also run in the browser. Keep a fixed allowlist;
  // never package the local server, configured providers or investigation state.
  const evidenceModules = ['liquidity-events.mjs', 'promotion-context.mjs', 'migration-observer.mjs', 'solana-verification.mjs', 'raydium-verification.mjs'];
  for (const file of evidenceModules) {
    const source = await readFile(join(root, 'src', file), 'utf8');
    await writeFile(join(output, file), source.replaceAll("from '../worker/core.mjs'", "from './core.mjs'"));
  }
  const media = [];
  const video = join(root, 'docs', 'mintlens-demo.mp4');
  let videoStat;
  try { videoStat = await lstat(video); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (videoStat) {
    if (!videoStat.isFile()) throw new Error('Demo video must be a regular reviewed file.');
    await cp(video, join(output, 'mintlens-demo.mp4'));
    recording.workspace.demo.videoUrl = '/mintlens-demo.mp4';
    media.push('/mintlens-demo.mp4');
  }
  await writeFile(join(output, 'recording.json'), JSON.stringify(recording, null, 2) + '\n');
  const memos = [];
  for (const id of Object.keys(recording.investigations)) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new Error('Invalid recorded case ID.');
    const file = `${id}.md`; await cp(join(root, 'demo', 'memos', file), join(output, 'memos', file)); memos.push(`/memos/${file}`);
  }
  return { output, files: ['/', '/index.html', ...names.map(n => `/${n}`), ...dataModules.map(n => `/${n}`), ...evidenceModules.map(n => `/${n}`), '/chart-vendor.js', '/chart-LICENSE.txt', '/chart-NOTICE.txt', '/recording.json', ...memos, ...media] };
}
