import { fanScene, fanBlockReason } from "../src/components/MainTabs/TaVnIndex/AIPatternFinder/fan";
it("rejects provisional, stale and non-comparable anchors", () => {
  const basis = "ADJUSTED_CUMULATIVE";
  expect(fanBlockReason(basis, false, false)).toBeNull();
  for (const x of [
    fanBlockReason(basis, true, false),
    fanBlockReason(basis, false, true),
    fanBlockReason(basis, false, false, { partialToday: true }),
    fanBlockReason(basis, false, false, { isStale: true }),
    fanBlockReason("NOMINAL_UNADJUSTED", false, false),
  ])
    expect(x).toBeTruthy();
});
it("anchors a 20-day fan to the matching closed snapshot only", () => {
  const t = {
    ticker: "AAA",
    asOf: "2026-12-30",
    analogFan: {
      count: 12,
      horizons: Array.from({ length: 20 }, (_, i) => i + 1),
      p25: Array(20).fill(-0.1),
      p50: Array(20).fill(0),
      p75: Array(20).fill(0.2),
    },
  };
  const last = { date: t.asOf, close: 100 };
  expect(fanScene(t, "BBB", last)).toEqual([]);
  expect(fanScene(t, "AAA", { ...last, partial: true })).toEqual([]);
  expect(fanScene(t, "AAA", { ...last, date: "2026-12-29" })).toEqual([]);
  expect(fanScene({ ...t, analogFan: { ...t.analogFan, count: 7 } }, "AAA", last)).toEqual([]);
  const [cone] = fanScene(t, "AAA", last);
  expect(cone.kind === "cone" && cone.steps[19]).toEqual({ k: 20, lo: 90, mid: 100, hi: 120 });
});
import { it, expect } from "vitest";
import { extract, stroke, smooth, norm } from "../src/components/MainTabs/TaVnIndex/AIPatternFinder/geometry";
function raster() {
  const data = new Uint8ClampedArray(100 * 60 * 4);
  const pixel = (x: number, y: number) => data.set([0, 204, 110, 255], 4 * (y * 100 + x));
  return { image: { width: 100, height: 60, data }, pixel };
}
it("interpolates skipped pointer positions in both directions without modifying undo state", () => {
  const a = [0, 0, 0, 0, 0];
  expect(stroke(a, 4, 1, 0)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  expect(stroke(a, 0, 1, 4)).toEqual([1, 0.75, 0.5, 0.25, 0]);
  expect(a[2]).toBe(0);
  expect(norm(smooth([3, 4, 3], 100))).toEqual([0.5, 0.5, 0.5]);
});
it("preserves time across missing line pixels and rejects empty and flat paths", () => {
  const { image, pixel } = raster();
  expect(() => extract(image, false, false, 0)).toThrow();
  for (let i = 0; i < 100; i++) if (i < 20 || i > 68) pixel(i, 50 - Math.round(i * 0.4));
  const r = extract(image, false, false, 1);
  expect(r.gaps).toBe(1);
  expect(r.series[48]).toBeCloseTo(0.5, 1);
  const flat = raster();
  for (let i = 0; i < 100; i++) flat.pixel(i, 30);
  expect(() => extract(flat.image, false, false, 1)).toThrow();
  expect(() => extract(image, false, false, 2)).toThrow();
});
it("excludes candle wicks and supports reversed palettes", () => {
  const { image, pixel } = raster();
  for (let x = 5; x < 96; x += 10)
    for (let i = x - 2; i <= x + 2; i++)
      for (let y = i === x ? 1 : 10 + (x - 5) / 5; y <= (i === x ? 55 : 30 + (x - 5) / 5); y++) pixel(i, y);
  const up = extract(image, true, false, 0),
    down = extract(image, true, true, 0);
  expect(up.points.length).toBe(10);
  expect(up.points[0].y).toBe(10);
  expect(down.points[0].y).toBe(30);
});
