import { fileURLToPath } from 'node:url';
import { createIncidentStore } from '../src/incidents.mjs';

const store = createIncidentStore({ root: fileURLToPath(new URL('..', import.meta.url)) });
const [action, id, status, revision, note, ...extra] = process.argv.slice(2);
try {
  if (action === 'list' && !id) console.log(JSON.stringify(await store.list(), null, 2));
  else if (action === 'review' && id && status && revision && note && !extra.length) console.log(JSON.stringify(await store.update({ id, status, expectedRevision: Number(revision), note }), null, 2));
  else throw new Error('Usage: incidents list; incidents review <id> <acknowledged|resolved> <revision> <review-note>');
} catch (error) { console.error(`MintLens: ${error.message}`); process.exitCode = 1; }
