import test from "node:test";
import assert from "node:assert/strict";
import { dtw, match, prepare, validate } from "../src/market/patternFinder/engine.js";
import { buildKeoghEnvelope, lbKeogh, scales, volumeSimilarity } from "../src/market/patternFinder/analogPro.js";
import { indexMarket, search } from "../src/market/patternFinder/search.js";
const q = { window: 21, mode: "advanced", where: "now", min: 0, preset: "vcp", filters: [], logic: "all" };
test("LB <= DTW with path normalization and safe floor", () => {
  for (let j = 1; j <= 40; j++) {
    const ref = prepare(Array.from({ length: 128 }, (_, i) => 10 + Math.sin(i / 20)));
    const y = prepare(ref.x.map((v, i) => 1 + v + Math.sin((i * j) / 200) * 0.6)).x;
    const { upper, lower } = buildKeoghEnvelope(ref.x);
    assert.ok(lbKeogh(y, upper, lower) * Math.sqrt(128 / 255) <= 1 - dtw(ref.x, y) / 100 + 1e-10);
    const a = y.map((v) => 10 + v),
      full = match(ref, a, "advanced");
    assert.deepEqual(match(ref, a, "advanced", undefined, undefined, full.score - 1e-6), full);
  }
});
test("volume similarity, dry-up, opt-in validation and scales", () => {
  const v = [500, 400, 300, 250, 150],
    bars = v.map((volume) => ({ volume }));
  const r = volumeSimilarity(v, bars);
  assert.equal(r.volScore, 100);
  assert.ok(r.volumeSlope < 0);
  assert.ok(volumeSimilarity(v, bars.reverse()).volScore < 70);
  assert.equal(volumeSimilarity(v, [{ volume: null }]).volScore, null);
  assert.deepEqual(scales(63, true), [63, 47, 79]);
  assert.deepEqual(scales(252, true), [252, 189, 315]);
  assert.throws(() => validate({ ...q, proOptions: { volumeWeight: 1.1 } }));
  assert.throws(() => validate({ ...q, proOptions: { multiScale: "yes" } }));
});
test("short scale selected and price/volume combined without affecting legacy search", () => {
  const bars = Array.from({ length: 15 }, (_, i) => ({
    date: String(i + 10),
    close: 10 + i,
    open: 10 + i,
    high: 11 + i,
    low: 9 + i,
    volume: 30 - i,
  }));
  const idx = indexMarket(
    {
      seriesOf: new Map([["AAA", bars]]),
      universe: [{ ticker: "AAA" }],
      expected: bars.map((b) => b.date),
      benchBars: bars,
    },
    "24",
  );
  assert.equal(search(idx, q).scanned, 0);
  const [r] = search(idx, { ...q, proOptions: { multiScale: true, volumeWeight: 0.2 } }).rows;
  assert.equal(r.matchedWindow, 15);
  assert.equal(r.bars.length, 15);
  assert.equal(r.score, 0.8 * r.priceScore + 0.2 * r.volScore);
});
