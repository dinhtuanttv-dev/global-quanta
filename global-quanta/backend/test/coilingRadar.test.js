import assert from "node:assert/strict";
import test from "node:test";
import { coilingRadar } from "../src/market/patternFinder/coilingRadar.js";
import { prepare, sample, templates, match } from "../src/market/patternFinder/engine.js";
import { indexMarket, search } from "../src/market/patternFinder/search.js";
const ref = prepare(templates.vcp);
const bars = sample(templates.vcp, 63).map((x, i) => {
  const close = 100 + 10 * (i < 54 ? x : i < 56 ? 0.84 : 0.805);
  const spread = i < 56 ? 0.45 : 0.05;
  return {
    date: String(100 + i),
    open: close,
    high: close + spread,
    low: close - spread,
    close,
    volume: i < 56 ? 100 : 30,
  };
});
test("coiling VCP relaxes only last leg in opted-in current search", () => {
  const radar = coilingRadar(bars);
  assert.equal(radar.state, "COILING_READY");
  const idx = indexMarket(
    {
      benchBars: bars,
      expected: bars.map((b) => b.date),
      universe: [{ ticker: "AAA" }],
      seriesOf: new Map([["AAA", bars]]),
    },
    "162",
  );
  const q = { where: "now", mode: "advanced", window: 63, preset: "vcp", min: 65, filters: [], logic: "all" };
  assert.ok(search(idx, q).rows[0].reasons.includes("Khác hướng nhịp"));
  const r = search(idx, { ...q, proOptions: { radar: true } });
  assert.equal(r.rows[0].coiling.state, "COILING_READY");
  assert.deepEqual(r.rows[0].reasons, []);
  assert.equal(r.total, 1);
  const bad = match(ref, [100, 99, 105, 109, 107, 110, 108, 107], "original", "vcp", null, null, radar);
  assert.ok(bad.reasons.includes("Khác hướng nhịp"));
});
test("insufficient volume or history cannot relax gates", () => {
  assert.equal(coilingRadar(bars.slice(-15)), null);
  assert.equal(coilingRadar([...bars, { ...bars.at(-1), volume: null }]), null);
  assert.equal(coilingRadar(bars.map((b) => ({ ...b, volume: 100, high: 115, low: 90 }))).state, "NORMAL");
});
