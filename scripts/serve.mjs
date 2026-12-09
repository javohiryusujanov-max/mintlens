import { configuredDataProvider, PROJECT_ROOT } from '../src/provider.mjs';
import { createInvestigator } from '../src/investigation.mjs';
import { createWorkspace } from '../src/workspace.mjs';
import { createWebServer } from '../src/web-server.mjs';

const port = Number(process.env.MINTLENS_PORT || 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('MINTLENS_PORT must be a port from 1024 to 65535.');
const provider = configuredDataProvider();
const investigator = createInvestigator({ researcher: provider.research, inspector: provider.inspectPool,
  eventsPage: provider.liquidityEventsPage, transactionReader: provider.transactionReader,
  migrationObserver: provider.migrationObserver, promotionReader: provider.promotionReader, access: provider.access });
const workspace = createWorkspace({ root: PROJECT_ROOT, investigator });
const server = createWebServer({ root: PROJECT_ROOT, investigator, workspace, access: provider.access });
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set MINTLENS_PORT to another port.` : 'MintLens could not start the local server.'); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`MintLens local workspace: http://127.0.0.1:${port}\nQuestions wait for your AI client. No provider requests are made by refreshing this page.`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
