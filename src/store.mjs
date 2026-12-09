import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { mintAddress } from '../worker/core.mjs';

export async function atomicJson(path, value) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
  } finally { await rm(temporary, { force: true }); }
}

export async function readBaseline(root, address) {
  mintAddress(address);
  try { return JSON.parse(await readFile(join(root, '.local', 'latest', `${address}.json`), 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('The local baseline is unreadable. Preserve it and fix or move that file before replacing it.');
  }
}

export async function saveResearch(root, report) {
  const address = mintAddress(report.facts.address);
  if (!/^[a-f0-9-]{36}$/.test(report.id)) throw new Error('Invalid report ID.');
  const path = join(root, '.local', 'reports', `${report.id}.json`);
  await atomicJson(path, report);
  // A failed pool query must not erase the last usable comparison baseline.
  if (report.facts.poolsAvailable && report.facts.poolCount > 0) {
    await atomicJson(join(root, '.local', 'latest', `${address}.json`), report);
  }
  return path;
}
