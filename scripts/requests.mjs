import { configuredDataProvider, PROJECT_ROOT } from '../src/provider.mjs';
import { createInvestigator } from '../src/investigation.mjs';
import { createWorkspace } from '../src/workspace.mjs';

async function main() {
  const [command, id, ...extra] = process.argv.slice(2);
  const provider = configuredDataProvider();
  const investigator = createInvestigator({ researcher: provider.research, inspector: provider.inspectPool,
    eventsPage: provider.liquidityEventsPage, transactionReader: provider.transactionReader,
    migrationObserver: provider.migrationObserver, promotionReader: provider.promotionReader, access: provider.access });
  const workspace = createWorkspace({ root: PROJECT_ROOT, investigator });
  let result;
  if (command === 'list' && !id) result = await workspace.list();
  else if (['start', 'get', 'prompt'].includes(command) && id && !extra.length) result = await workspace[command]({ id });
  else throw new Error('Usage: requests list; start <id>; get <id>; prompt <id>');
  console.log(JSON.stringify(result, null, 2));
}
main().catch(error => { console.error(`MintLens: ${error.message}`); process.exitCode = 1; });
