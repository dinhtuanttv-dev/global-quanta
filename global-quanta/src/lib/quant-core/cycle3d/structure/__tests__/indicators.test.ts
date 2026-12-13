import { describe, expect, it } from "vitest";
import { alignmentSeries, buildWeeks, dailySeries, signedVolume, trendTemplateCount } from "../indicators";
import { DEFAULT_PARAMS } from "../params";
import { cycleBars, flatIndex, pathBars } from "../__fixtures__/synth";

describe("cycle3d · indicators", () => {
  it("alignment = +1 khi MA ngắn nằm trên MA dài, −1 khi ngược lại", () => {
    expect(alignmentSeries([[5], [4], [3], [2], [1]])[0]).toBe(1);
    expect(alignmentSeries([[1], [2], [3], [4], [5]])[0]).toBe(-1);
    expect(alignmentSeries([[1], [2], [NaN], [4], [5]])[0]).toBeNaN();
  });
  it("Trend Template đếm 7 điều kiện giá", () => {
    expect(trendTemplateCount(100, 90, 80, 70, 69, 110, 50)).toBe(7);
    expect(trendTemplateCount(60, 90, 80, 70, 71, 110, 50)).toBeLessThan(4);
  });
  it("V± ∈ [−1, 1]: toàn tuần tăng => +1", () => {
    const b = [1, 2, 3, 4].map((c, i) => ({ date: `${i}`, open: c, high: c, low: c, close: c, volume: 5 }));
    expect(signedVolume(b, 3, 3)).toBe(1);
    expect(signedVolume(b, 1, 3)).toBeNaN();
  });
  it("xu hướng tăng đều: alignment = +1 nên Y ≥ 0 (P là hạng so với chính lịch sử, không phải mức); Y, Z trong [−1, 1]", () => {
    const bars = pathBars([[700, 0.002, 0.008, 1]], 3);
    const d = dailySeries(bars, DEFAULT_PARAMS);
    const ys = d.y.filter(Number.isFinite);
    // P cần SMA150 (149 phiên) rồi 200 giá trị để xếp hạng => Y có từ phiên thứ 349
    expect(d.y.findIndex(Number.isFinite)).toBe(149 + 199);
    expect(d.alignment[d.alignment.length - 1]).toBe(1);
    expect(ys[ys.length - 1]).toBeGreaterThanOrEqual(0);
    const w = buildWeeks(bars, d, DEFAULT_PARAMS, flatIndex(bars));
    for (const x of w) {
      if (Number.isFinite(x.y)) expect(Math.abs(x.y)).toBeLessThanOrEqual(1);
      if (Number.isFinite(x.z)) expect(Math.abs(x.z)).toBeLessThanOrEqual(1);
    }
    expect(w[w.length - 1].rs).toBeGreaterThan(0);
  });
  it("không có chỉ số: RS = NaN nhưng Z vẫn tính từ giá và khối lượng", () => {
    const bars = cycleBars(2);
    const w = buildWeeks(bars, dailySeries(bars, DEFAULT_PARAMS), DEFAULT_PARAMS);
    expect(w.every((x) => Number.isNaN(x.rs))).toBe(true);
    expect(w.filter((x) => Number.isFinite(x.z)).length).toBeGreaterThan(200);
  });
  it("Y tuần = Y ngày tại phiên cuối tuần (không nhìn sang tuần sau)", () => {
    const bars = cycleBars(4);
    const d = dailySeries(bars, DEFAULT_PARAMS);
    const w = buildWeeks(bars, d, DEFAULT_PARAMS);
    for (const x of w) expect(Object.is(x.y, d.y[x.dayIndex])).toBe(true);
  });
});
