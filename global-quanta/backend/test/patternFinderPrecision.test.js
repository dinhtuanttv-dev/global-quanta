import test from "node:test";
import assert from "node:assert/strict";
import { indexMarket, search } from "../src/market/patternFinder/search.js";
import { indicators, evaluate, match, prepare, sample, templates } from "../src/market/patternFinder/engine.js";
import { volumeSimilarity, scales, profiles } from "../src/market/patternFinder/analogPro.js";
const dates = Array.from({ length: 350 }, (_, i) => String(100 + i));
const bar = (i, c = 100 + i) => ({
  date: dates[i],
  open: c,
  low: c - 0.1,
  high: c + 0.1,
  close: c,
  volume: 100,
  value: 6e9,
});
const candles = (n) => Array.from({ length: n }, (_, i) => bar(i));
function market(bars, benchBars = candles(32), audit) {
  return indexMarket(
    {
      seriesOf: new Map([["AAA", bars]]),
      universe: [{ ticker: "AAA" }],
      benchBars,
      expected: [...new Set(benchBars.map((b) => b.date))],
      audit,
    },
    benchBars.at(-1).date,
  );
}
const query = {
  window: 21,
  mode: "advanced",
  where: "now",
  min: 65,
  series: [0, 0.5, 1],
  filters: [],
  logic: "all",
  proOptions: { multiScale: true, radar: true },
};
test("multiscale ranking equals an exhaustive history scan including near matches", () => {
  for (const preset of ["vcp", "cup", "breakout"]) {
    const ref = prepare(templates[preset]);
    const a = sample(templates[preset], 63).map((x, i) => ({ ...bar(i, 100 + 20 * x), volume: 1000 + 10 * i }));
    for (let i = 63; i < 100; i++) a.push({ ...bar(i, 119 + Math.sin(i / 4)), volume: 1200 + i });
    const idx = market(a, a);
    for (const weight of [0, 0.2, 0.6, 1]) {
      const r = search(idx, {
        ...query,
        series: undefined,
        preset,
        window: 63,
        where: "history",
        proOptions: { multiScale: true, volumeWeight: weight },
      });
      const candidates = [];
      for (const n of scales(63, true))
        for (let i = a.length - 1; i >= n - 1; i--) {
          const window = a.slice(i + 1 - n, i + 1);
          const m = match(
            ref,
            window.map((b) => b.close),
            "advanced",
            preset,
          );
          if (!m) continue;
          const vol = volumeSimilarity(profiles[preset], window).volScore;
          const score = (1 - weight) * m.score + weight * vol;
          candidates.push({ n, end: a[i].date, score, valid: m.reasons.length === 0 && score >= query.min });
        }
      const [best] = candidates.sort((x, y) => Number(y.valid) - Number(x.valid) || y.score - x.score);
      assert.equal(r.near, !best.valid);
      assert.equal(r.rows[0].end, best.end);
      assert.equal(r.rows[0].matchedWindow, best.n);
      assert.ok(Math.abs(r.rows[0].score - best.score) < 1e-10);
    }
  }
});
test("no filter crosses a market gap when short scale wins", () => {
  const bars = candles(32).filter((_, i) => i !== 16);
  bars.at(-1).volume = 200;
  const idx = market(bars),
    filters = ["roc", "rvol", "liquid", "rising", "near", "cross", "retest", "obv", "cmf"];
  const ema = indicators(bars, idx.pos);
  for (const v of Object.values(evaluate(filters, bars, bars.length - 1, ema))) assert.equal(v, "UNKNOWN");
  const r = search(idx, { ...query, filters: ["roc", "rvol", "liquid"] });
  assert.equal(r.total, 0);
  assert.deepEqual(r.unsupported, ["AAA"]);
});
test("short patterns use enough contiguous context for dry-up, not a longer pivot", () => {
  const bars = candles(32);
  bars[11].high = 500;
  const q = { ...query, series: bars.slice(-15).map((_, i) => i / 14) };
  for (let i = 17; i < 32; i++) bars[i] = bar(i, 100 + (i - 17) * 2);
  const hit = search(market(bars), q).rows[0];
  assert.equal(hit.matchedWindow, 15);
  assert.equal(hit.coiling.metrics.pivot, 126.1);
  assert.equal(search(market(bars.filter((_, i) => i !== 16)), q).rows[0].coiling, null);
});
test("21-bar spike uses 24 observations and ignores older highs for breakout", () => {
  const a = candles(32);
  a[8].high = 145;
  for (const b of a.slice(-4)) b.volume = 30;
  Object.assign(a.at(-1), { open: 131, close: 140, high: 160, low: 130 });
  const q = { ...query, proOptions: {}, series: a.slice(-21).map((b) => (b.close - 111) / 29) };
  assert.deepEqual(search(market(a), q).rows[0].microFlags, ["UPPER_WICK", "THIN_SPIKE"]);
  assert.deepEqual(search(market(a.filter((_, i) => i !== 10)), q).rows[0].microFlags, ["UPPER_WICK"]);
});
test("conflicting index closes cannot change outcomes by ordering", () => {
  const b = candles(32);
  for (const rows of [
    [b[0], bar(0, 150)],
    [bar(0, 150), b[0]],
  ])
    assert.ok(!market(b, [...rows, ...b.slice(1)]).bench.get(dates[0]));
  assert.equal(market(b, [b[0], ...b]).bench.get(dates[0]), 100);
});
