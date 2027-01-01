import test from "node:test";
import assert from "node:assert/strict";
import { createFinder } from "../src/market/patternFinder/service.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { sessions } from "../src/market/patternFinder/sessions.js";
import { templates, sample } from "../src/market/patternFinder/engine.js";
import { indexMarket, search } from "../src/market/patternFinder/search.js";
import { volumeSimilarity } from "../src/market/patternFinder/analogPro.js";
const day = "2026-12-30",
  dates = sessions(["2026-09-01", day], day).slice(-63);
const bars = sample(templates.vcp, 63).map((x, i) => {
  const close = 100 + 20 * x;
  return { date: dates[i], close, open: close, high: close + 1, low: close - 1, volume: 1000 + 100 * i };
});
const q = {
  window: 63,
  mode: "advanced",
  where: "now",
  preset: "vcp",
  proOptions: {},
  min: 90,
  filters: [],
  logic: "all",
};
const input = (other) => ({
  universe: [{ ticker: "AAA" }, { ticker: "BBB" }],
  benchBars: bars,
  seriesOf: new Map([
    ["AAA", bars],
    ["BBB", other],
  ]),
});
test("a missing volume should never promote the same price pattern", () => {
  const idx = indexMarket(input(bars.map((b, i) => (i === 9 ? { ...b, volume: null } : b))), day);
  const r = search(idx, { ...q, proOptions: { volumeWeight: 0.2 } });
  assert.equal(r.total, 0);
  assert.deepEqual(r.unsupported, ["BBB"]);
  assert.equal(
    volumeSimilarity(
      Float64Array.from(bars, (b) => b.volume),
      bars,
    ).volScore,
    100,
  );
});
test("watch retries a previously unseen late symbol once and merges events", async () => {
  let loads = 0;
  const finder = createFinder({
    load: async () => input(++loads === 1 ? bars.slice(0, -1) : bars),
    day: () => day,
    store: createMemoryStore(),
  });
  try {
    await finder.save("owner", { name: "late", query: q, watch: true });
    assert.equal((await finder.refresh()).updated, 0);
    assert.equal((await finder.saved("owner"))[0].pending, 1);
    assert.equal((await finder.refresh()).updated, 1);
    const [item] = await finder.saved("owner");
    assert.deepEqual(item.matches.map((x) => x[0]).sort(), ["AAA", "BBB"]);
    assert.deepEqual(item.events, []); // vẫn là lượt lập mốc của cùng một phiên
    assert.equal(loads, 2);
  } finally {
    finder.close();
  }
});
test("a confirmed day without trades should not be retried as late", () => {
  const idx = indexMarket({ ...input(bars.slice(0, -1)), audit: { zero: ["BBB@" + day] } }, day);
  assert.deepEqual(search(idx, q).pending, []);
});
