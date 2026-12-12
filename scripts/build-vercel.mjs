import { buildDemo } from '../src/demo-build.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const { output } = await buildDemo();
const html = await readFile(join(output, 'index.html'), 'utf8');
await writeFile(join(output, 'index.html'), html.replace('content="recorded"', 'content="hosted"'));
console.log('Built public explorer; API credentials remain server-side runtime variables.');
