import { setHolidayProvider } from "../src/market/calendar.js";
import test from "node:test";
import assert from "node:assert/strict";
import { sample, templates, prepare, match } from "../src/market/patternFinder/engine.js";
import { catalog, detect } from "../src/market/patternFinder/catalog.js";
import { sessions } from "../src/market/patternFinder/sessions.js";
const shapes = {
  inverse: [140, 110, 130, 90, 130, 110, 140],
  double: [130, 100, 120, 100, 130],
  triple: [130, 100, 120, 100, 120, 100, 130],
  bigW: [145, 100, 140, 100, 145],
  vcp: templates.vcp.map((v) => 100 + v * 30),
  cup: [130, 115, 103, 100, 103, 115, 130, 122, 129],
  flag: [100, 120, 140, 132, 138],
  breakout: [93, 120, 100, 120, 108, 120, 110, 123],
  low: [120, 100],
  round: [140, 117, 105, 100, 105, 117, 140],
  shoulders: [90, 120, 100, 140, 100, 120, 90],
  top: [90, 120, 100, 120, 90],
  threeTop: [90, 120, 100, 120, 100, 120, 90],
  bigM: [90, 140, 90, 140, 90],
  high: [100, 120],
};
function bars(path, n) {
  return sample(path, n).map((close) => ({ open: close, close, low: close - 1, high: close + 1 }));
}
for (const g of catalog)
  test(g.id + " accepts a positive shape and rejects short, flat inputs", () => {
    const b = bars(shapes[g.id], g.n);
    if (g.id === "low")
      b.splice(-2, 2, { open: 105, close: 100, high: 105, low: 99 }, { open: 99, close: 106, high: 107, low: 98 });
    if (g.id === "high")
      b.splice(
        -2,
        2,
        { open: 115, close: 120, high: 121, low: 114 },
        { open: 121, close: 114, high: 122, low: 113 },
      );
    assert.ok(detect(g, b));
    assert.equal(detect(g, b.slice(1)), undefined);
    assert.equal(detect(g, bars([100, 100], g.n)), undefined);
  });
test("high shape score cannot qualify as a rule-based double bottom", () => {
  const rule = catalog.find((g) => g.id === "double");
  const weak = sample(templates.double, 63).map((x, i) => Math.max(100 + 30 * x, i > 31 ? 111 : 100));
  assert.ok(match(prepare(templates.double), weak, "original", "double").score > 90);
  assert.equal(detect(rule, bars(weak, 63)), undefined);
});
test("exchange exceptions are excluded without skipping the next actual session", () => {
  for (const [first, closed, next] of [
    ["2024-04-26", "2024-04-29", "2024-05-02"],
    ["2025-04-29", "2025-05-02", "2025-05-05"],
    ["2025-12-31", "2026-01-02", "2026-01-05"],
    ["2026-08-28", "2026-08-31", "2026-09-03"],
    ["2026-11-23", "2026-11-24", "2026-11-25"],
  ]) {
    assert.deepEqual(sessions([first, next], next), [first, next]);
    assert.throws(() => sessions([first, closed], closed));
  }
});
test("calendar separates missing sessions from an independently verified day off", () => {
  const observed = ["2025-06-05", "2025-06-09"];
  assert.deepEqual(sessions(observed, observed[1]), [observed[0], "2025-06-06", observed[1]]);
  assert.deepEqual(
    sessions(observed, observed[1], (d) => observed.includes(d)),
    observed,
  );
});
test("an observed VNINDEX gap cannot declare itself a holiday", () => {
  setHolidayProvider((date) => date === "2025-06-06");
  try {
    assert.ok(sessions(["2025-06-05", "2025-06-09"], "2025-06-09").includes("2025-06-06"));
  } finally {
    setHolidayProvider(null);
  }
});
