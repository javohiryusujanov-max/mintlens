import { markdownText, pct, usd } from '../worker/core.mjs';

export const FINDINGS = {
  snapshot_reviewed: 'A selected pool was checked against its own pool response. These observations do not establish a liquidity withdrawal.',
  sample_changed: 'The membership of the returned pool sample changed. Compare matched pools separately; the sample does not establish a market-wide liquidity change.',
  same_pool_change_observed: 'Reported USD liquidity changed across matched pools between the recorded captures. Its cause remains unresolved.',
  insufficient_evidence: 'The available observations are insufficient to establish the requested explanation.',
  removal_events_observed: 'Provider-reported liquidity-removal events were returned for the verified pool and requested interval. Event presence alone does not explain the full net liquidity change or establish fraud.',
  withdraw_instruction_observed: 'A selected successful Solana transaction contains a matching PumpSwap withdraw instruction decoded with a pinned official IDL. Actual token outputs, the full net liquidity change and fraud are not established by this finding.',
  migration_instruction_observed: 'A selected successful Solana transaction contains a matching Pump.fun migrate instruction decoded with a pinned official IDL. The destination pool is recorded; migration does not establish safety or explain every liquidity change.',
};

// Quantitative statements are rendered from this registry, never copied from an AI draft.
export function evidenceRegistry(state) {
  const facts = []; const sources = [];
  const source = (value, id = value?.id) => {
    if (value?.status === 'available') sources.push({ id, name: value.name, capturedAt: value.observedAt, endpoint: value.endpoint, url: value.url, sha256: value.sha256 });
  };
  const add = (id, label, value, unit, refs) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || !refs.length || refs.some(ref => !sources.some(item => item.id === ref.sourceId))) return;
    facts.push({ id, label, value, unit, refs });
  };
  const ref = (sourceId, pointer) => ({ sourceId, pointer });
  for (const entry of state.report?.sources ?? []) source(entry);
  if (state.previous && state.comparison) source(state.previous.sources?.find(item => item.id === 'E3'), 'B3');
  const f = state.report?.facts;
  if (f) {
    add('token.price_usd', 'Reported token price', f.priceUsd, 'USD', [ref('E2', '/data/attributes/price_usd')]);
    add('token.market_cap_usd', 'Reported verified market cap', f.marketCapUsd, 'USD', [ref('E2', '/data/attributes/market_cap_usd')]);
    add('token.fdv_usd', 'Reported fully diluted valuation', f.fdvUsd, 'USD', [ref('E2', '/data/attributes/fdv_usd')]);
    add('sample.pool_count', 'Valid pools in the returned first-page sample', f.poolCount, 'count', [ref('E3', '/data')]);
    for (const pool of f.pools) {
      add(`pool.${pool.address}.liquidity_usd`, `Pool ${pool.address} reported liquidity`, pool.liquidityUsd, 'USD', [ref('E3', `${pool.pointer}/reserve_in_usd`)]);
    }
  }
  if (state.comparison) {
    const sample = state.comparison.sample;
    const refs = [ref('B3', '/data'), ref('E3', '/data')];
    add('comparison.matched_pool_count', 'Pool identities present in both samples', sample.matchedPoolCount, 'count', refs);
    add('comparison.added_pool_count', 'Pool identities added to the sample', sample.addedPools.length, 'count', refs);
    add('comparison.removed_pool_count', 'Pool identities missing from the later sample', sample.removedPools.length, 'count', refs);
    add('comparison.missing_liquidity_count', 'Matched pools without complete liquidity values', sample.missingLiquidityCount, 'count', refs);
    add('comparison.matched_liquidity_change_usd', 'USD liquidity difference for matched pools with values in both captures', sample.matchedLiquidityUsd?.absolute, 'USD', refs);
    add('comparison.matched_liquidity_change_pct', 'USD liquidity change for matched pools with values in both captures', sample.matchedLiquidityUsd?.changePct, 'percent', refs);
  }
  for (const entry of state.followups.filter(item => item.status === 'available')) {
    const observation = entry.observation;
    sources.push({ id: entry.sourceId, name: 'Specific-pool follow-up', capturedAt: observation.capturedAt, ...observation.source, sha256: entry.sha256 });
    add(`${entry.sourceId}.liquidity_usd`, `Follow-up pool ${entry.poolAddress} reported liquidity`, observation.facts.liquidityUsd, 'USD', [ref(entry.sourceId, '/data/attributes/reserve_in_usd')]);
    const side = observation.facts.baseTokenId === `solana_${state.address}` ? 'base' : 'quote';
    add(`${entry.sourceId}.token_price_usd`, 'Investigated token price in the follow-up pool', observation.facts.tokenPriceUsd, 'USD', [ref(entry.sourceId, `/data/attributes/${side}_token_price_usd`)]);
    add(`${entry.sourceId}.volume_24h_usd`, 'Follow-up pool reported trailing daily volume', observation.facts.volume24hUsd, 'USD', [ref(entry.sourceId, '/data/attributes/volume_usd/h24')]);
  }
  for (const query of state.eventQueries ?? []) {
    if (!query.report?.sources.length) continue;
    sources.push(...query.report.sources);
    const refs = query.report.sources.map(source => ref(source.id, '/data'));
    add(`${query.id}.removal_count`, `Provider-reported removals in returned records for pool ${query.poolAddress} and the requested interval`, query.report.summary.removals, 'count', refs);
    add(`${query.id}.addition_count`, 'Provider-reported additions in returned records for the requested interval', query.report.summary.additions, 'count', refs);
    add(`${query.id}.combined_removal_usd`, 'Reported combined value of both tokens in returned removal events', query.report.summary.combinedRemovalUsd, 'USD', refs);
  }
  for (const entry of state.transactionChecks ?? []) {
    const report = entry.report; if (!report?.source) continue;
    sources.push(report.source);
    add(`${entry.id}.slot`, 'Slot reported by the transaction RPC', report.slot, 'slot', [ref(entry.id, '/result/slot')]);
    if (report.instructionVerified) add(`${entry.id}.matching_instruction_count`, `Matching committed ${report.kind === 'migration' ? 'migration' : 'withdraw'} instructions decoded with the pinned IDL`, report.instructions.length, 'count', [ref(entry.id, '/result/transaction/message/instructions'), ref(entry.id, '/result/meta')]);
  }
  for (const entry of state.migrationObservations ?? []) {
    if (!entry.report?.source) continue; sources.push(entry.report.source);
    if (entry.report.acknowledgedAt) add(`${entry.id}.received_report_count`, 'Matching migration reports received during the bounded observation window', entry.report.records.length, 'count', [ref(entry.id, '/records')]);
  }
  for (const entry of state.promotionChecks ?? []) {
    if (!entry.report?.source) continue; sources.push(entry.report.source);
    add(`${entry.id}.order_count`, 'Valid promotion-order records in the returned DEX Screener response', entry.report.orders.length, 'count', [ref(entry.id, '/')]);
  }
  return { facts, sources };
}

export function limitations(state) {
  const decoded = (state.transactionChecks ?? []).some(entry => entry.report?.instructionVerified);
  const confirmed = (state.transactionChecks ?? []).some(entry => entry.report?.transactionSucceeded);
  const items = [
    decoded ? 'Selected successful onchain operations were decoded with a pinned official IDL. Instruction minimum-output arguments are not actual received quantities; fraud and the cause of the full net USD liquidity change remain unresolved.'
      : confirmed ? 'RPC confirmed a selected transaction outcome, but no matching committed liquidity operation was established by the decoder.'
      : (state.eventQueries ?? []).some(query => query.report?.sources.length)
      ? 'Liquidity-event records are provider-reported; transaction links have not been independently verified onchain. Removal events alone do not quantify the cause of a net USD liquidity change or prove fraud.'
      : 'No usable liquidity-event or transaction evidence was collected. USD liquidity changes alone cannot establish withdrawals; price changes affect valuation.',
    'Pool coverage is the returned first page. Reported pool liquidity is not executable trade depth.',
    'Capture times record retrieval and do not guarantee provider freshness.',
  ];
  if (!state.previous) items.push('No comparable earlier baseline was available. A snapshot cannot establish a change.');
  if (state.comparison?.sample.compositionChanged) items.push('Pool membership changed between samples; additions and omissions do not prove deposits, withdrawals or migration.');
  if (state.report?.coverage.available !== 3) items.push('Some initial sources were unavailable. Missing values remain unknown.');
  if (state.baselineWarning) items.push(state.baselineWarning);
  if (state.comparison?.sample.missingLiquidityCount) items.push('Some matched pools lack comparable liquidity values and are excluded from the aggregate change.');
  if (state.followups.some(item => item.status !== 'available')) items.push('At least one follow-up failed or was interrupted; it supplies no supporting fact.');
  if (state.result?.stopReasons.includes('time_limit')) items.push('The investigation time limit ended; further queries were stopped.');
  for (const query of state.eventQueries ?? []) {
    if (query.report && !query.report.coverage.complete) items.push(`Event query ${query.id} is partial; counts cover only validated returned records. Missing records cannot be interpreted as no events.`);
    if (query.report?.summary.removals > 0 && query.report.summary.combinedRemovalUsd === null) items.push(`Event query ${query.id} has removal records but no complete reported USD total.`);
    if (query.status.startsWith('unsupported_') || query.status === 'unavailable' || query.status === 'pending') items.push(`Event query ${query.id} has no usable event coverage (${query.status}).`);
    if (query.incidents?.warning) items.push(query.incidents.warning);
    if (query.incidents?.conflicts) items.push(`Event query ${query.id} conflicts with earlier saved event evidence; its incident needs review.`);
  }
  for (const entry of state.transactionChecks ?? []) {
    if (entry.report?.status === 'not_found') items.push(`${entry.id}: this RPC returned no transaction; limited history or availability cannot be interpreted as proof that the reference never occurred.`);
    if (entry.report?.status === 'conflict' || entry.report?.status === 'identity_mismatch') items.push(`${entry.id}: source identity, slot, time or pool evidence conflicts. No verified-operation finding is available from this check.`);
    if (entry.report?.status === 'transaction_failed') items.push(`${entry.id}: the RPC reports a failed transaction, which cannot confirm a committed liquidity operation.`);
    if (['pending', 'unavailable'].includes(entry.status)) items.push(`${entry.id}: transaction verification is ${entry.status}; its reserved request supplies no positive verification.`);
  }
  for (const entry of state.migrationObservations ?? []) items.push(`${entry.id}: ${entry.report?.scope ?? 'Migration observation is unavailable or interrupted. No historical or zero-migration claim is supported.'}`);
  for (const entry of state.promotionChecks ?? []) items.push(`${entry.id}: ${entry.report?.scope ?? 'Promotion context is unavailable. No organic-launch or payer-identity conclusion is supported.'}`);
  return items;
}

export function investigationMarkdown(state) {
  const registry = evidenceRegistry(state);
  const selected = state.result.factIds.map(id => registry.facts.find(fact => fact.id === id));
  const format = fact => fact.unit === 'USD' ? usd(fact.value) : fact.unit === 'percent' ? pct(fact.value) : String(fact.value);
  const cite = fact => [...new Set(fact.refs.map(ref => ref.sourceId))].map(id => `[${id}](#${id.toLowerCase()})`).join(' ');
  return [
    '# MintLens investigation', '', `Question: ${markdownText(state.goal)}`, `Mint: ${state.address}`, 'Network: Solana',
    `Evidence mode: ${state.mode}`, 'AI execution: host client supplies decisions; local tools enforce evidence and call limits.',
    `Data access: ${state.access?.backend ?? 'unspecified'}.`,
    ...(state.previous ? [`Comparison captures: ${state.previous.completedAt} to ${state.report.completedAt}.`] : []),
    `Started: ${state.startedAt}`, `Closed: ${state.closedAt}`, '', '## Finding', '', FINDINGS[state.result.finding],
    'Causal status: unresolved.', '', '## Checked observations', '',
    ...(selected.length ? selected.map(fact => `- ${markdownText(fact.label)}: **${format(fact)}**. ${cite(fact)}`) : ['No quantitative observation was selected; evidence was insufficient.']),
    '', '## Liquidity-event windows', '',
    ...((state.eventQueries ?? []).length ? state.eventQueries.flatMap(query => [
      `- ${query.id}: ${query.window.since} to ${query.window.until}. ${query.historical ? 'Historical interval. ' : ''}Status: ${query.status}.`,
      ...(query.report?.events.filter(event => event.kind === 'remove').slice(0, 10).map(event => `  - Provider-reported removal at ${event.timestamp}: [transaction reference](${event.transactionUrl}). ${event.refs.map(ref => `[${ref.sourceId}](#${ref.sourceId.toLowerCase()})`).join(' ')}`) ?? []),
    ]) : ['No event window was queried.']),
    '', '## Additional source checks', '',
    ...(state.transactionChecks ?? []).flatMap(entry => [`- ${entry.id}: transaction check for ${entry.referenceSourceId}, status ${entry.status}.`,
      ...(entry.report ? [`  - ${markdownText(entry.report.detail ?? entry.report.scope)} [RPC reference](${entry.report.source.url}).`,
        ...entry.report.instructions.map(instruction => `  - Decoded ${instruction.kind}; pool ${instruction.poolAddress}. [Pinned IDL](${entry.report.decoder.url}).`)] : [])]),
    ...(state.migrationObservations ?? []).flatMap(entry => [`- ${entry.id}: bounded migration observation, status ${entry.status}.`,
      ...(entry.report ? [`  - Observed ${entry.report.window.since} to ${entry.report.window.until}.`, ...entry.report.records.map(record => `  - Provider migration report received ${record.observedAt}: [transaction reference](${record.transactionUrl}).`)] : [])]),
    ...(state.promotionChecks ?? []).flatMap(entry => [`- ${entry.id}: promotion context, status ${entry.status}.`,
      ...(entry.report?.orders.map(order => `  - Order type: ${markdownText(order.type)}; status: ${order.status ?? 'unknown'}; payment timestamp as reported: ${order.paymentTimestampRaw ?? 'unknown'}.`) ?? [])]),
    '', '## Limits and unanswered questions', '', ...limitations(state).map(item => `- ${item}`),
    '', '## Agent decisions', '', 'These are the host client\'s recorded selection reasons, not independently verified factual claims.', '',
    ...state.decisions.map(item => `- ${markdownText(item.kind)}: ${markdownText(item.rationale)}`),
    '', '## Sources', '',
    ...registry.sources.flatMap(item => [`<a id="${item.id.toLowerCase()}"></a>`, `### ${item.id} — ${markdownText(item.name)}`, '',
      `Captured: ${item.capturedAt}.`, `Endpoint: ${item.endpoint}`, `[Provider explorer](${item.url})`, `Payload SHA-256: ${item.sha256 ?? 'unavailable'}`, '']),
    'Data provided by [CoinGecko](https://www.coingecko.com/en/api). Generated by MintLens.', '',
  ].join('\n');
}
