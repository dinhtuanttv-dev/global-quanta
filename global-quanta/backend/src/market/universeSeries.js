// Chuỗi giá ĐIỀU CHỈNH CỘNG DỒN cho cả universe scanner — dùng chung cho Cycle Fingerprint v2 và Radar Top 20.
//   1. Kho (createScreenerSeries — không gọi SSI): nhận khi priceBasis = ADJUSTED_CUMULATIVE.
//   2. Mã kho chưa khôi phục được chuỗi cộng dồn (độ khớp danh nghĩa < 90%) -> /ta-series (nguồn đã dùng cho CF3), 2 luồng.
//   Chỉ nhận ADJUSTED_CUMULATIVE; mã còn lại bỏ qua (đếm skipped).
import { createScreenerSeries } from "./strategies/screenerSeries.js";
import { ICB_KV } from "./sectors/icbTaxonomy.js";

export async function mapLimit(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k]); } }));
}

export async function loadAdjustedUniverse({ store, corporateActions, taSeries = null, historyDays = 1826, asOf, yieldEvery = 0 }) {
  const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
  if (!universe.length) throw new Error("Chưa có universe.");
  const icb = (await store.getKv(ICB_KV))?.value ?? null;
  // Explicit asOf bypasses the shared day memo on a late-data refresh.
  if (asOf) await corporateActions?.prefetch?.(universe.map((u) => u.ticker)).catch(() => {});
  const loadSeries = await createScreenerSeries({ store, corporateActions, historyDays }).prepare(universe.map((u) => u.ticker), { asOf });
  const seriesOf = new Map();
  let skipped = 0, viaTaSeries = 0;
  const retry = [];
  let built = 0, gate = Promise.resolve();
  await mapLimit(universe, 6, async (u) => {
    // PF-01: kho trả lời ngay trong microtask nên cả vòng chặn event loop; nơi gọi theo yêu cầu người dùng thì nhường định kỳ.
    // Các luồng đi qua cùng một cổng nối tiếp: nếu mỗi luồng tự nhường, những luồng còn lại chạy tiếp và vẫn dồn vài chục mã vào một nhịp.
    if (yieldEvery && ++built % yieldEvery === 0) await (gate = gate.then(() => new Promise((resolve) => setImmediate(resolve))));
    try {
      const r = await loadSeries(u.ticker);
      if (r?.priceBasis !== "ADJUSTED_CUMULATIVE") { retry.push(u.ticker); return; }
      const bars = (r.bars ?? []).filter((b) => !b.partial && b.close > 0);
      if (bars.length) seriesOf.set(u.ticker, bars);
    } catch { retry.push(u.ticker); }
  });
  await mapLimit(retry, 2, async (t) => {
    try {
      const r = taSeries ? await taSeries.get({ symbol: t, range: "5y", limit: 1400 }) : null;
      if (r?.priceBasis !== "ADJUSTED_CUMULATIVE") { skipped++; return; }
      seriesOf.set(t, (r.bars ?? []).filter((b) => !b.partial && b.close > 0)); viaTaSeries++;
    } catch { skipped++; }
  });
  const benchBars = (await loadSeries.index("VNINDEX")).filter((b) => !b.partial && b.close > 0);
  const sectorOf = new Map(Object.entries(icb?.symbols ?? {}).map(([t, v]) => [t, v?.l2 ?? null]));
  return { universe, seriesOf, benchBars, sectorOf, icb, skipped, viaTaSeries };
}
