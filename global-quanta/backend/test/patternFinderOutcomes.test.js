import test from "node:test";
import assert from "node:assert/strict";
import { beatStats, fanFor, fanUnits, quantile, microFlags, excessReturns } from "../src/market/patternFinder/outcomes.js";
import { pack, unpack } from "../src/market/patternFinder/transfer.js";
test("benchmark survives worker transport and missing values stay null", async () => {
  const benchBars = [
    { date: "2026-12-29", close: 100 },
    { date: "2026-12-30", close: 110 },
  ];
  const raw = unpack(await pack({ benchBars, seriesOf: new Map() }, benchBars[1].date));
  assert.deepEqual(raw.benchBars, benchBars);
  const m = new Map(raw.benchBars.map((b) => [b.date, b.close]));
  assert.ok(Math.abs(excessReturns(m, benchBars[0].date, benchBars[1].date, 0.15) - 0.05) < 1e-8);
  assert.equal(excessReturns(m, "missing", benchBars[1].date, 0.15), null);
});
test("missing observations never count as losses", () => {
  const r = beatStats([{ excess5: -10 }, { excess5: 10 }, { excess5: null }]);
  assert.equal(r.beatVniRate[5], 0.5);
  assert.equal(r.sampleSize[5], 2);
  assert.equal(r.beatVniRate[60], null);
});
test("fan shrinks to the market baseline and scales with the target's own volatility", () => {
  assert.equal(quantile([1, 2, 3], 0.25), 1);
  assert.equal(quantile([1, 2, 3], 0.5), 2);
  const flat = (v) => Array(20).fill(v),
    own = fanUnits([flat(1), flat(1), flat(1)]),
    base = { p25: flat(-1), p50: flat(0), p75: flat(1) };
  const a = fanFor(own, 0.01, 60, 3, base),
    b = fanFor(own, 0.03, 60, 3, base);
  assert.ok(Math.abs(a.p50[19] - Math.expm1(0.005)) < 1e-4); // trọng số 60/(60+60)
  assert.ok(Math.abs(b.p50[19] - Math.expm1(0.015)) < 1e-4);
  assert.ok(a.p25[19] <= a.p50[19] && a.p50[19] <= a.p75[19]);
});
test("daily warning flags are separate from score", () => {
  const base = Array.from({ length: 23 }, (_, i) => ({ high: 101, low: 99, volume: i < 20 ? 100 : 30 }));
  assert.deepEqual(microFlags([...base, { high: 120, low: 100, open: 101, close: 103 }]), [
    "UPPER_WICK",
    "THIN_SPIKE",
  ]);
});
