import { isSessionDate } from "../src/market/calendar.js";
import { exchangeClosures } from "../src/market/patternFinder/sessions.js";
function fixtureDates(n) {
  const a = [];
  for (let i = 1; a.length < n; i++) {
    const d = new Date(Date.UTC(2023, 0, i)).toISOString().slice(0, 10);
    if (isSessionDate(d) && !exchangeClosures.includes(d)) a.push(d);
  }
  return a;
}
const days = fixtureDates(560);
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  match,
  prepare,
  templates,
  validate,
  evaluate,
  indicators,
  dtw,
} from "../src/market/patternFinder/engine.js";
import { indexMarket, search } from "../src/market/patternFinder/search.js";
import { createFinder } from "../src/market/patternFinder/service.js";
import { readFeatureFlags } from "../src/market/featureFlags.js";

const q = { preset: "vcp", mode: "original", where: "now", window: 63, min: 65, filters: [], logic: "all" };
const ref = prepare(templates.vcp);
function fixture() {
  const bars = Array.from({ length: 560 }, (_, i) => {
    const close = 100 + ref.x[Math.round(((i - 497) * 127) / 62)] * 30 || 99 + Math.cos(i);
    return {
      date: days[i],
      close,
      open: close,
      high: close + 1,
      low: close - 1,
      volume: 1000,
      value: 6e9,
    };
  });
  const seriesOf = new Map([
    ["AAA", bars],
    ["BBB", bars.map((b) => ({ ...b }))],
    ["CCC", bars.slice(0, -1)],
  ]);
  return { seriesOf, benchBars: bars, universe: [...seriesOf.keys()].map((ticker) => ({ ticker })) };
}
const data = fixture(),
  day = data.benchBars.at(-1).date,
  idx = indexMarket(data, day);
test("flags default to no change", () => {
  assert.equal(readFeatureFlags({}).patternFinder, undefined);
  assert.equal(
    readFeatureFlags({ FEATURE_AI_PATTERN_FINDER: "1", FEATURE_PATTERN_HISTORY: "0" }).finderHistory,
    false,
  );
});
test("Invalid OHLC is quarantined locally and EMA warm-up restarts after that gap", () => {
  const sample = fixture();
  const broken = sample.seriesOf.get("BBB")[470];
  broken.close = broken.high + 1;
  const index = indexMarket(sample, day),
    item = index.stocks.get("BBB");
  assert.ok(!item.bars.some((b) => b.date === broken.date));
  assert.equal(search(index, q).total, 2);
  assert.equal(search(index, { ...q, window: 126 }).scanned, 1);
  const ema = indicators(item.bars, index.pos);
  assert.equal(ema[200].at(-1), null);
  assert.ok(Number.isFinite(ema[50].at(-1)));
  assert.ok(search(index, { ...q, filters: ["C200"] }).unsupported.includes("BBB"));
  assert.ok(broken.close > broken.high);
});
test("invariance and constrained DTW", () => {
  for (const path of Object.values(templates)) {
    const a = prepare(path),
      b = path.map((x) => 50 * x + 10);
    const hit = match(a, b, "advanced");
    assert.ok(hit.score > 99.999);
    assert.equal(dtw(a.x, a.x), 100);
    assert.equal(match(a, [1, 1, 1], "advanced"), null);
  }
});
test("VCP shrink gate excludes expanding pullbacks", () => {
  const hit = match(ref, [100, 120, 117, 121, 113, 122, 111, 125], "original", "vcp");
  assert.ok(hit.reasons.some((x) => x.includes("co hẹp")));
});
test("bad input and stale universe", () => {
  for (const diff of [
    { window: 22 },
    { filters: ["fake"] },
    { scope: [] },
    { series: [0, 1, 0] },
    { preset: "constructor" },
    { min: NaN },
    { preset: null, series: [0.5, 0.5, 0.5] },
  ])
    assert.throws(() => validate({ ...q, ...diff }));
  assert.throws(() => indexMarket(data, "2030-01-01"));
});
test("stable order, no stale prices and same-window exclusion", () => {
  const result = search(idx, q);
  assert.deepEqual(
    result.rows.map((x) => x.symbol),
    ["AAA", "BBB"],
  );
  assert.equal(result.skipped, 1);
  assert.equal(result.rows[0].future.length, 0);
  assert.deepEqual(
    search(idx, { ...q, preset: undefined, symbol: "AAA" }).rows.map((x) => x.symbol),
    ["BBB"],
  );
});
test("insufficient EMA is unknown and filters never quietly pass", () => {
  const a = data.benchBars;
  assert.equal(evaluate(["C200"], a, 50, indicators(a)).C200, "UNKNOWN");
  assert.equal(search(idx, { ...q, filters: ["rvol"] }).rows.length, 0);
});
test("history uses future observations only after selection", () => {
  const a = fixture(),
    cut = a.benchBars[530].date;
  const before = search(indexMarket(a, cut), { ...q, where: "history" });
  a.seriesOf.get("BBB")[540].close = 100000;
  assert.deepEqual(search(indexMarket(a, cut), { ...q, where: "history" }), before);
});
test("real worker, cache, account isolation and daily watch idempotency", async (t) => {
  const kv = new Map(),
    store = {
      getKv: async (k) => ({ value: kv.get(k) }),
      setKv: async (k, v) => kv.set(k, v),
      listKv: async () => [...kv.keys()],
    };
  let count = 0;
  const finder = createFinder({
    store,
    day: () => day,
    load: async () => {
      count++;
      return fixture();
    },
  });
  t.after(() => finder.close());
  const r = await finder.scan(q);
  assert.equal(r.total, 2);
  assert.deepEqual(await finder.scan(q), r);
  assert.equal(count, 1);
  await Promise.all(["A", "B"].map((name) => finder.save("one", { name, query: q, watch: true })));
  assert.equal((await finder.saved("one")).length, 2);
  assert.deepEqual(await finder.saved("other"), []);
  // Bộ giả có một mã trễ đúng một phiên: lượt thường để chờ, lượt cuối ngày mới chốt.
  assert.deepEqual(await finder.refresh(), { updated: 0, pending: 2 });
  assert.equal((await finder.refresh({ final: true })).updated, 2);
  // Lượt đầu lập mốc: hai mã khớp sẵn không phải tin mới.
  const [first] = await finder.saved("one");
  assert.equal(first.baseline, true);
  assert.equal(first.matches.length, 2);
  assert.deepEqual(first.events, []);
  assert.equal((await finder.refresh()).updated, 0);
});
