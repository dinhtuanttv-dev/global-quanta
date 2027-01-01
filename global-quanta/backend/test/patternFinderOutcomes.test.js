import test from "node:test";
import assert from "node:assert/strict";
import { analogStats, microFlags, excessReturns } from "../src/market/patternFinder/outcomes.js";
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
test("paired counts and complete paths only", () => {
  const rows = [90, 110, 120].map((p, i) => ({
    after: Array(i === 2 ? 19 : 20).fill(p),
    price: 100,
    excess5: i === 2 ? null : p - 100,
  }));
  const { beatVniRate, analogFan } = analogStats(rows);
  assert.equal(beatVniRate[5], 0.5);
  assert.equal(beatVniRate[60], null);
  assert.equal(analogFan.count, 2);
  assert.ok(Math.abs(analogFan.p50[19]) < 1e-10);
  assert.ok(analogFan.p25[0] < 0 && analogFan.p75[0] > 0);
  assert.equal(analogStats(rows.slice(1)).analogFan, null);
});
test("daily warning flags are separate from score", () => {
  const base = Array.from({ length: 23 }, (_, i) => ({ high: 101, low: 99, volume: i < 20 ? 100 : 30 }));
  assert.deepEqual(microFlags([...base, { high: 120, low: 100, open: 101, close: 103 }]), [
    "UPPER_WICK",
    "THIN_SPIKE",
  ]);
});
