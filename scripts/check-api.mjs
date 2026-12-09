import { loadEnvFile } from 'node:process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
try { loadEnvFile(`${root}/.env`); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const key = process.env.COINGECKO_PRO_API_KEY;
if (!key || !/^CG-[A-Za-z0-9_-]{16,}$/.test(key)) {
  console.error('Configure COINGECKO_PRO_API_KEY privately in .env before running this check.');
  process.exit(1);
}

async function get(path) {
  const response = await fetch(`https://pro-api.coingecko.com/api/v3${path}`, {
    headers: { 'x-cg-pro-api-key': key, accept: 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Official API returned HTTP ${response.status}.`); }
  return response.json();
}

try {
  const ping = await get('/ping');
  if (typeof ping.gecko_says !== 'string') throw new Error('Unexpected ping response.');
  const usage = await get('/key');
  const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const token = await get(`/onchain/networks/solana/tokens/${mint}`);
  if (token.data?.attributes?.address !== mint || token.data?.id !== `solana_${mint}`) throw new Error('Solana response identity mismatch.');
  const result = { checkedAt: new Date().toISOString(), authentication: 'passed',
    plan: usage.plan, requestsPerMinute: usage.rate_limit_request_per_minute,
    monthlyCredits: usage.monthly_call_credit, remainingCredits: usage.current_remaining_monthly_calls,
    solanaTokenRead: 'passed', endpoints: ['/ping', '/key', '/onchain/networks/solana/tokens/{mint}'],
    expiryFromIssuanceEmail: '2026-12-31', paidOnlyFeatureCoverage: 'Feature-specific checks are still required.' };
  await writeFile(`${root}/.local/api-access-verification.json`, JSON.stringify(result, null, 2) + '\n', { mode: 0o600 });
  const receiptPath = `${root}/.local/api-access-registration.json`;
  try {
    const receipt = JSON.parse(await readFile(receiptPath, 'utf8'));
    receipt.status = 'key_received_and_verified'; receipt.key_received = true; receipt.key_tested = true;
    receipt.verification_file = '.local/api-access-verification.json';
    await writeFile(receiptPath, JSON.stringify(receipt, null, 2) + '\n', { mode: 0o600 });
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  // Never log request headers, keys, raw account responses, or email bodies.
  console.log(JSON.stringify(result, null, 2));
} catch {
  console.error('CoinGecko access verification failed. Check network access and the issued key; no credential was printed.');
  process.exitCode = 1;
}
