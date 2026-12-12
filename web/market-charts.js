// Lazy-loaded: no chart runtime or provider requests in the recorded walkthrough.
export async function mountPriceChart(container, candles, migration) {
  const { createChart, CandlestickSeries, HistogramSeries, createSeriesMarkers } = await import('./chart-vendor.js');
  if (!container.isConnected) return () => {};
  const chart = createChart(container, { autoSize: true, height: 320, layout: { textColor: '#566B73', background: { type: 'solid', color: '#ffffff' }, attributionLogo: true }, grid: { vertLines: { color: '#eef2f3' }, horzLines: { color: '#eef2f3' } }, timeScale: { timeVisible: true }, rightPriceScale: { borderColor: '#dce5e7' } });
  const multiplier = (candles.at(-1)?.close ?? 1) < 0.0001 ? 1000000 : 1;
  const unit = document.createElement('p'); unit.className = 'small muted chart-unit'; unit.textContent = multiplier === 1 ? 'Price axis: USD per token' : 'Price axis: USD per 1,000,000 tokens (display scale only)'; container.before(unit);
  const precision = Math.min(14, Math.max(2, Math.ceil(-Math.log10((candles.at(-1)?.close || 1) * multiplier)) + 3));
  const prices = chart.addSeries(CandlestickSeries, { upColor: '#0b6e54', downColor: '#bf4855', wickUpColor: '#0b6e54', wickDownColor: '#bf4855', borderVisible: false, priceFormat: { type: 'price', precision, minMove: 10 ** -precision } });
  prices.setData(candles.map(c => ({ time: c.time, open: c.open * multiplier, high: c.high * multiplier, low: c.low * multiplier, close: c.close * multiplier })));
  const volumes = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'volume' });
  volumes.priceScale().applyOptions({ visible: false, scaleMargins: { top: 0.83, bottom: 0 } });
  prices.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.24 } });
  volumes.setData(candles.map(c => ({ time: c.time, value: c.volume, color: c.close >= c.open ? '#cce3da' : '#f0d5d9' })));
  const time = migration?.instructionVerified ? Date.parse(migration.blockTime) / 1000 : NaN;
  if (Number.isFinite(time) && candles.length && time >= candles[0].time && time <= candles.at(-1).time + 3600) {
    const candle = candles.filter(c => c.time <= time).at(-1);
    if (candle) createSeriesMarkers(prices, [{ time: candle.time, position: 'aboveBar', shape: 'arrowDown', color: '#0b6e54', text: `Verified migration ${migration.blockTime}` }]);
  }
  chart.timeScale().fitContent();
  return () => { chart.remove(); unit.remove(); };
}
