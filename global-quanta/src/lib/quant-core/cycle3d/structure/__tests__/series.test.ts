import { describe, expect, it } from "vitest";
import { atr, ema, isoWeekKey, rankPct, rollingMax, sma, weeklyBars } from "../series";
import { tradingDays } from "../__fixtures__/synth";

describe("cycle3d · series", () => {
  it("SMA và EMA khớp cách tính tay; NaN trước khi đủ kỳ", () => {
    const v = [1, 2, 3, 4, 5, 6];
    expect(sma(v, 3)).toEqual([NaN, NaN, 2, 3, 4, 5]);
    const e = ema(v, 3);
    expect(e[1]).toBeNaN();
    expect(e[2]).toBeCloseTo(2);
    expect(e[3]).toBeCloseTo(4 * 0.5 + 2 * 0.5);
  });
  it("SMA khởi động lại sau NaN, không lan NaN mãi", () => {
    expect(sma([NaN, 1, 2, 3], 2)).toEqual([NaN, NaN, 1.5, 2.5]);
  });
  it("ATR Wilder hạt giống bằng TB true range", () => {
    const bars = [10, 11, 12, 13].map((c, i) => ({ date: `2024-01-0${i + 1}`, open: c, high: c + 1, low: c - 1, close: c, volume: 1 }));
    const a = atr(bars, 2);
    expect(a[0]).toBeNaN();
    expect(a[1]).toBeCloseTo(2);
    expect(a[2]).toBeCloseTo(2);
  });
  it("tuần ISO đúng ở ranh giới năm", () => {
    expect(isoWeekKey("2024-12-30")).toBe("2025-W01");
    expect(isoWeekKey("2021-01-03")).toBe("2020-W53");
    expect(isoWeekKey("2026-12-11")).toBe("2026-W50");
    expect(isoWeekKey("2026-01-01")).toBe("2026-W01");
  });
  it("gộp tuần: ngày = phiên cuối, KL cộng dồn, chỉ số phiên cuối đúng", () => {
    const d = tradingDays("2024-01-01", 10);
    const bars = d.map((x, i) => ({ date: x, open: i, high: i + 2, low: i - 1, close: i + 1, volume: 10 }));
    const { bars: w, lastDay, nDays } = weeklyBars(bars);
    expect(w).toHaveLength(2);
    expect(w[0]).toMatchObject({ date: "2024-01-05", open: 0, high: 6, low: -1, close: 5, volume: 50 });
    expect(lastDay).toEqual([4, 9]);
    expect(nDays).toEqual([5, 5]);
  });
  it("hạng phân vị gồm giá trị hiện tại: chuỗi tăng dần cho +1", () => {
    const r = rankPct([1, 2, 3, 4, 5], 3, 2);
    expect(r[0]).toBeNaN();
    expect(r[4]).toBe(1);
    expect(rankPct([5, 4, 3], 3, 3)[2]).toBeCloseTo(2 / 3 - 1);
  });
  it("cực đại trượt", () => { expect(rollingMax([1, 3, 2, 0], 2)).toEqual([NaN, 3, 3, 2]); });
});
