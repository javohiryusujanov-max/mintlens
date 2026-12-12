import { readFile } from 'node:fs/promises';
import { PRESETS, mintAddress } from '../worker/core.mjs';
import { createInvestigator } from '../src/investigation.mjs';
import { configuredDataProvider } from '../src/provider.mjs';

async function main() {
  const [command, first, second, third, ...extra] = process.argv.slice(2);
  const provider = configuredDataProvider();
  const investigator = createInvestigator({ researcher: provider.research, inspector: provider.inspectPool, eventsPage: provider.liquidityEventsPage,
    transactionReader: provider.transactionReader, migrationObserver: provider.migrationObserver, promotionReader: provider.promotionReader, access: provider.access });
  let result;
  if (command === 'start' && first && second && !third && !extra.length) {
    const address = mintAddress(PRESETS.find(item => item.symbol.toLowerCase() === first.toLowerCase())?.address ?? first);
    result = await investigator.start({ address, goal: second });
  } else if (command === 'get' && first && !second) result = await investigator.get({ id: first });
  else if (command === 'follow' && first && second && third && !extra.length) result = await investigator.follow({ id: first, poolAddress: second, rationale: third });
  else if (command === 'events' && first && second && third && [0, 2, 3].includes(extra.length)) result = await investigator.events({ id: first, poolAddress: second, rationale: third,
    maxPages: extra.length === 3 ? Number(extra[2]) : 1, ...(extra.length ? { since: extra[0], until: extra[1] } : {}) });
  else if (command === 'verify' && first && second && third && extra.length === 1) result = await investigator.verifyReference({ id: first, sourceId: second, recordId: third, rationale: extra[0] });
  else if (command === 'migrations' && first && second && !extra.length) result = await investigator.observeMigrations({ id: first, rationale: second, ...(third ? { seconds: Number(third) } : {}) });
  else if (command === 'promotions' && first && second && !third && !extra.length) result = await investigator.promotions({ id: first, rationale: second });
  else if (command === 'finish' && first && second && !third) {
    let draft;
    try { draft = JSON.parse(await readFile(second, 'utf8')); }
    catch { throw new Error('The conclusion draft could not be read as JSON.'); }
    if (!draft || typeof draft !== 'object' || Array.isArray(draft) || Object.keys(draft).some(key => !['finding', 'factIds', 'rationale'].includes(key))) throw new Error('Draft must contain only finding, factIds and rationale.');
    result = await investigator.finish({ id: first, ...draft });
  } else throw new Error('Usage: investigate start <mint|usdc|sol> <question>; get <id>; follow <id> <pool> <reason>; events <id> <pool> <reason> [since until [maxPages]]; verify <id> <F1|L1|M1> <recordId> <reason>; migrations <id> <reason> [seconds]; promotions <id> <reason>; finish <id> <draft.json>');
  console.log(JSON.stringify(result, null, 2));
}
main().catch(error => { console.error(`MintLens: ${error.message}`); process.exitCode = 1; });
