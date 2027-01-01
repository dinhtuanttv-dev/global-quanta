// Reproducible synthetic worker load probe. No data provider or credentials required.
import { createFinder } from "../backend/src/market/patternFinder/service.js";
import { sessions } from "../backend/src/market/patternFinder/sessions.js";
import assert from "node:assert/strict";
const day = "2025-12-15",
  dates = sessions(["2020-01-01", day], day);
const universe = Array.from({ length: 500 }, (_, i) => ({
  ticker: "A" + i.toString(36).toUpperCase().padStart(2, "0"),
}));
const query = { window: 63, mode: "advanced", where: "now", preset: "vcp", min: 65, filters: [], logic: "all" };
let loads = 0,
  seed = 8;
async function load() {
  loads++;
  const seriesOf = new Map(
    universe.map(({ ticker }) => {
      let c = 100;
      const bars = dates.map((date) => {
        seed = (seed * 16807) % 2147483647;
        const open = c;
        c *= 1 + 0.035 * (seed / 2147483647 - 0.5);
        return {
          date,
          open,
          close: c,
          low: Math.min(open, c) - 1,
          high: Math.max(open, c) + 1,
          volume: 1000 + (seed % 500),
          value: 1e9,
        };
      });
      return [ticker, bars];
    }),
  );
  return { universe, seriesOf, benchBars: dates.map((date) => ({ date })) };
}
const finder = createFinder({ load, day: () => day });
async function measure(name, task) {
  const t = performance.now(),
    r = await task();
  console.log(
    name,
    Math.round(performance.now() - t),
    "ms",
    r.windows ?? r.groups.length,
    "windows/groups",
    Math.round(process.memoryUsage().rss / 1048576),
    "MiB RSS",
  );
  return r;
}
try {
  const cold = await measure("initial", () => finder.scan(query));
  assert.equal(cold.scanned, 500);
  const cached = await measure("cache", () => finder.scan(query));
  assert.deepEqual(cold, cached);
  const catalog = await measure("library", () => finder.catalog(null));
  assert.equal(catalog.groups.length, 15);
  const history = await measure("history", () => finder.scan({ ...query, where: "history" }));
  assert.equal(history.windows, 126000);
  assert.equal(loads, 1);
  const start = performance.now();
  const pro = await measure("pro", () =>
    finder.scan({ ...query, where: "history", proOptions: { multiScale: true, volumeWeight: 0.2 } }),
  );
  assert.equal(pro.windows, 378000);
  assert.ok(performance.now() - start < 45000);
} finally {
  finder.close();
}
