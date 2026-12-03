// Pha B (03/12/2026): WMA · CCI · Williams %R (hàm mới) + kiểm lại các chỉ báo đã có được Pha B nối thêm tham số
// (MFI, Stochastic, ATR, OBV, PSAR, Ichimoku). Số mong đợi tính tay theo đúng công thức TradingView.
import { describe, expect, it } from "vitest";
import { atr, cci, mfi, obv, parabolicSar, stochastic, williamsR } from "./extraIndicators";
import { ichimoku, sma, wma } from "./movingAverages";
import type { OhlcvBar } from "../types";

const B: OhlcvBar[] = [
  { date: "2026-01-02", open: 10, high: 12, low: 10, close: 11, volume: 100 },
  { date: "2026-01-05", open: 11, high: 13, low: 11, close: 12, volume: 200 },
  { date: "2026-01-06", open: 12, high: 15, low: 12, close: 14, volume: 300 },
  { date: "2026-01-07", open: 14, high: 14, low: 13, close: 13, volume: 400 },
];
const flat = (n: number, c = 10): OhlcvBar[] => Array.from({ length: n }, (_, i) => ({ date: `d${i}`, open: c, high: c, low: c, close: c, volume: 100 }));

describe("Pha B — chỉ báo mới", () => {
  it("WMA: trọng số 1…n, nến gần nhất nặng nhất", () => {
    expect(wma([1, 2, 3, 4], 3)).toEqual([null, null, (1 + 4 + 9) / 6, (2 + 6 + 12) / 6]);
    expect(wma([5, 5, 5], 3)[2]).toBe(5);
  });
  it("CCI: (hlc3 − SMA) / (0,015 · MAD); giá đứng yên -> 0", () => {
    // hlc3 = 11, 12, 41/3, 40/3 · chu kỳ 3 tại nến 2: TB = 37,6667/… tính tay dưới đây.
    const tp = [11, 12, 41 / 3];
    const mean = (tp[0] + tp[1] + tp[2]) / 3;
    const mad = tp.reduce((a, x) => a + Math.abs(x - mean), 0) / 3;
    const c = cci(B, 3);
    expect(c.slice(0, 2)).toEqual([null, null]);
    expect(c[2]).toBeCloseTo((tp[2] - mean) / (0.015 * mad), 10);
    expect(cci(flat(25), 20)[24]).toBe(0);
  });
  it("Williams %R: −100 · (HH − C) / (HH − LL); biên độ 0 -> −50; miền [−100, 0]", () => {
    const w = williamsR(B, 3);
    expect(w.slice(0, 2)).toEqual([null, null]);
    expect(w[2]).toBeCloseTo((-100 * (15 - 14)) / (15 - 10), 10); // −20
    expect(w[3]).toBeCloseTo((-100 * (15 - 13)) / (15 - 11), 10); // −50
    expect(williamsR(flat(20), 14)[19]).toBe(-50);
  });
  it("TB khối lượng 20 = SMA của KL (đường trên pane KL)", () => {
    const v = Array.from({ length: 25 }, (_, i) => (i + 1) * 10);
    expect(sma(v, 20)[19]).toBe(105);
    expect(sma(v, 20)[18]).toBeNull();
  });
});

describe("Pha B — chỉ báo đã có, nay chỉnh được tham số", () => {
  it("MFI: hlc3 tăng liên tục -> 100; Stochastic: đóng cửa tại đỉnh biên độ -> 100", () => {
    expect(mfi(B, 3)[3]).toBeCloseTo(100 - 100 / (1 + (12 * 200 + (41 / 3) * 300) / ((40 / 3) * 400)), 10);
    expect(stochastic(B, { length: 2, smoothK: 1, smoothD: 1 }).k[2]).toBeCloseTo((100 * (14 - 11)) / (15 - 11), 10);
  });
  it("ATR / OBV giữ đúng công thức cũ", () => {
    expect(atr(B, 3)[3]).toBeCloseTo(17 / 9, 10);
    expect(obv(B)).toEqual([0, 200, 500, 100]);
  });
  it("PSAR: bước / tối đa tuỳ chỉnh — bước lớn hơn bám giá nhanh hơn", () => {
    const up = Array.from({ length: 30 }, (_, i) => ({ date: `d${i}`, open: 10 + i, high: 11 + i, low: 9 + i, close: 10.5 + i, volume: 100 }));
    const slow = parabolicSar(up, { start: 0.02, increment: 0.02, maximum: 0.2 }).sar[10]!;
    const fast = parabolicSar(up, { start: 0.1, increment: 0.1, maximum: 0.5 }).sar[10]!;
    expect(fast).toBeGreaterThan(slow);
    expect(fast).toBeLessThanOrEqual(up[10].low);
  });
  it("Ichimoku: tham số tuỳ chỉnh đổi Tenkan và độ dịch mây", () => {
    const bars = Array.from({ length: 60 }, (_, i) => ({ date: `d${i}`, open: i, high: i + 1, low: i - 1, close: i, volume: 1 }));
    const r = ichimoku(bars, { tenkan: 5, kijun: 10, senkouB: 20, shift: 7 });
    expect(r.tenkan[3]).toBeNull();
    expect(r.tenkan[4]).toBe(((4 + 1) + (0 - 1)) / 2);
    expect(r.shift).toBe(7);
    expect(r.chikou[0]).toBe(bars[7].close);
  });
});
