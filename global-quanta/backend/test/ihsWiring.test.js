// IH3: bộ lọc Vai đầu vai ngược nối vào vòng quét bộ lọc kỹ thuật SAU công tắc FEATURE_IHS. Tắt (mặc định) -> y như main.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { IHS_STRATEGY_ID, STRATEGY_IDS, runTechnicalFilters, screenerCriteria, strategyIdsFor, strategyKvKey } from "../src/market/strategies/technicalFilters.js";
import { createStrategyJobs } from "../src/market/strategies/strategyJobs.js";
import { ledgerRows } from "../src/market/strategies/signalTracking.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";

const criteria = screenerCriteria({});
const END = Date.parse("2026-10-07T00:00:00Z");

function path(start, legs) {
  const out = [start];
  for (const [to, n] of legs) { const from = out.at(-1); for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n); }
  return out;
}
/** Mẫu IHS tiếp diễn (đường cổ ~100 nghìn đồng) kết thúc bằng phiên phá vỡ ×1,03, giá VND, GTGD ~100 tỷ/phiên. */
function ihsBars() {
  const closes = [...path(40, [[40, 150], [100, 150], [88, 15], [100, 15], [80, 20], [100, 20], [88, 15], [100, 12]]), 103.5].map((c) => c * 1000);
  return closes.map((c, i) => {
    const prev = i ? closes[i - 1] : c;
    const date = new Date(END - (closes.length - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date, open: prev, high: Math.max(c, prev) * 1.003, low: Math.min(c, prev) * 0.997, close: c, volume: 1_000_000 };
  });
}
async function makeService(tickers) {
  const store = createMemoryStore();
  await store.setKv("scanner:universe", { tickers: tickers.map((ticker) => ({ ticker, sector: "Test", name: `${ticker} Corp` })) });
  return { store };
}

test("công tắc FEATURE_IHS: mặc định tắt; tắt -> danh sách bộ lọc đúng 5 bộ của main; route bị chặn 404", () => {
  assert.equal(readFeatureFlags({}).ihs, false);
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_IHS: v }).ihs, true, v);
  for (const v of ["0", "", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_IHS: v }).ihs, false, String(v));
  assert.equal(strategyIdsFor(readFeatureFlags({})), STRATEGY_IDS);
  assert.equal(strategyIdsFor(null), STRATEGY_IDS);
  assert.deepEqual(STRATEGY_IDS, ["camslim", "base-breakout", "convergence", "sepa", "patterns"]);
  assert.deepEqual(strategyIdsFor({ ihs: true }), [...STRATEGY_IDS, IHS_STRATEGY_ID]);
  assert.equal(featureGate(readFeatureFlags({}), "ihs").status, 404);
  assert.equal(featureGate(undefined, "ihs").body.disabled, true);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_IHS: "1" }), "ihs"), null);
});

test("runTechnicalFilters: mặc định không có ihs; khi yêu cầu ihs thì 5 bộ lọc kia không đổi và ihs nhận mẫu phá vỡ", async () => {
  const service = await makeService(["AAA"]);
  const loadSeries = async () => ({ bars: ihsBars(), priceBasis: "ADJUSTED_CUMULATIVE" });
  const now = () => Date.parse("2026-10-08T09:00:00Z");
  const off = await runTechnicalFilters(service, { loadSeries, criteria, now });
  assert.deepEqual(Object.keys(off).sort(), [...STRATEGY_IDS].sort());
  const on = await runTechnicalFilters(service, { loadSeries, criteria, now, strategies: strategyIdsFor({ ihs: true }) });
  for (const id of STRATEGY_IDS) assert.deepEqual(on[id], off[id], `${id} phải y nguyên`);
  const d = on.ihs;
  assert.equal(d.strategy, "ihs");
  assert.equal(d.engine, "ihs-1.0.0");
  assert.equal(d.evidence.label, "Mô tả, chưa kiểm định");
  assert.equal(d.scannedCount, 1);
  assert.equal(d.resultCount, 1);
  const r = d.results[0];
  assert.equal(r.ticker, "AAA");
  assert.equal(r.status, "BREAKOUT");
  assert.equal(r.kind, "CONTINUATION");
  assert.ok(r.ihs.trigger > 100_000 && r.ihs.stops.type4 < r.ihs.neck, "mức giá theo VND của chuỗi");
  assert.ok(r.liquidity.avgValue20 >= 1.5e9);
  assert.deepEqual(d.statusCounts, { BREAKOUT: 1 });
});

test("job scanStrategies: tắt -> không ghi strategies:ihs; bật -> ghi; sổ tín hiệu không nhận IHS", async () => {
  const corporateActions = { get: async () => ({ covered: true, events: [] }) };
  const run = async (features) => {
    const service = await makeService(["AAA"]);
    const bars = ihsBars();
    await service.store.upsertBars("AAA", bars, "SSI");
    await service.store.upsertMarketDaily(bars.slice(-5).map((b) => ({ symbol: "AAA", ...b, value: b.close * b.volume })));
    const r = await createStrategyJobs({ service, corporateActions, features }).scanStrategies();
    return { r, ihs: (await service.store.getKv(strategyKvKey("ihs")))?.value ?? null };
  };
  const off = await run(undefined);
  assert.equal(off.ihs, null);
  assert.deepEqual(Object.keys(off.r.results), STRATEGY_IDS);
  const on = await run({ ihs: true });
  assert.equal(on.ihs?.strategy, "ihs");
  assert.equal(on.r.results.ihs, on.ihs.resultCount);
  assert.equal(on.r.ledger, off.r.ledger, "IHS không vào sổ tín hiệu");
  for (const id of STRATEGY_IDS) assert.equal(on.r.results[id], off.r.results[id]);
});

test("ledgerRows bỏ qua tài liệu ihs", () => {
  assert.deepEqual(ledgerRows({ ihs: { engine: "ihs-1.0.0", results: [{ ticker: "AAA", date: "2026-10-07", status: "BREAKOUT", metrics: { score: 80 } }] } }), []);
});
