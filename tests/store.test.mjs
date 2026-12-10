import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { research } from '../worker/core.mjs';
import { atomicJson, readBaseline, saveResearch } from '../src/store.mjs';
import { MINT, raw } from './fixtures.mjs';

test('restart reads the saved baseline and failed collection cannot overwrite it', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-store-'));
  try {
    assert.equal(await readBaseline(root, MINT), null);
    const successful = await research(MINT, { collector: async () => raw() });
    const path = await saveResearch(root, successful);
    assert.equal(JSON.parse(await readFile(path, 'utf8')).id, successful.id);
    const failed = await research(MINT, { collector: async () => ({}) });
    await saveResearch(root, failed);
    assert.equal((await readBaseline(root, MINT)).id, successful.id);
    await writeFile(join(root, '.local', 'latest', `${MINT}.json`), 'broken json');
    await assert.rejects(readBaseline(root, MINT), /unreadable/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('failed replacement leaves the previous complete JSON intact', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mintlens-atomic-'));
  try {
    const path = join(root, 'snapshot.json');
    await atomicJson(path, { previous: true });
    const circular = {}; circular.self = circular;
    await assert.rejects(atomicJson(path, circular));
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), { previous: true });
  } finally { await rm(root, { recursive: true, force: true }); }
});
